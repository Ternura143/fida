/* Unified 2-Tab Gear & Tackle Hub ("渔具中心": [🎒 我的渔具 | 🏪 渔具商店] × 7 Categories).
   Consolidates Tackle Box, Tackle Shop, Rod Shop, Live-Bait Bucket, Live-Bait Market,
   Float Tuning (调几钓几), and Big-Game Landing Weapons (抄网 / 316海钓搭钩 / 青铜脱镖鱼叉)
   into one cohesive, zero-submodal interface so players can equip and buy every category
   across all 5 angling methods in one place. */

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

const METHOD_KEYS = ['tai', 'lure', 'sea', 'fly', 'ice'];

const CATEGORIES = [
  ['all', '全部总览', 'All Gear'],
  ['rods', '鱼竿', 'Rods'],
  ['lines', '渔轮与主线', 'Reels & Lines'],
  ['hooks', '钩组与调漂', 'Hooks & Float'],
  ['lures', '拟饵与飞蝇', 'Lures & Flies'],
  ['baits', '饵料·活饵·窝料', 'Baits & Bucket'],
  ['landing', '起鱼利器(鱼叉/钩/网)', 'Landing Gear']
];

const LANDING_MODES = [
  {
    id: 'auto',
    icon: '⚖️',
    zh: '智能分级起鱼（推荐）',
    en: 'Smart Auto-Select (Recommended)',
    specZh: '<5.5kg 自适应抄网 · 5.5–16kg 316海钓搭钩 · ≥16kg 青铜脱镖重型鱼叉',
    specEn: '<5.5kg Landing Net · 5.5–16kg 316 Sea Gaff · ≥16kg Bronze-Dart Harpoon',
    descZh: '根据鱼体吨位与水域自动派出最匹配的起鱼装备：中小鱼轻柔抄网入护，中大凶猛掠食鱼下 316 不锈钢搭钩，巨物翻白直接祭出青铜脱镖重型鱼叉与尾绳锁鱼！',
    descEn: 'Automatically dispatches the proper landing weapon by catch weight: scaled net for standard fish, 316 stainless gaff for 5.5–16kg predators, and bronze toggle-dart harpoon for ≥16kg giants.'
  },
  {
    id: 'harpoon',
    icon: '🔱',
    zh: '青铜脱镖重型鱼叉优先',
    en: 'Bronze-Dart Harpoon Priority',
    specZh: '梣木碳纤复合长柄 · 四棱磷青铜倒刺脱镖 · 凯夫拉主绳 + 麻编尾绳（≥5.0kg 即可投刺！）',
    specEn: 'Ash/Carbon Shaft · Phosphor-Bronze Toggle Dart · Kevlar Line & Tail Noose (≥5.0kg)',
    descZh: '开启后，无论远海船钓还是水库/礁石岸钓，凡单尾 ≥5.0 kg 的大鱼翻白时，按【空格】即可亲手从右侧蓄势刺出青铜脱镖鱼叉，体验破水嵌背、抽杆脱镖与绷绳锁鱼的震撼手感！',
    descEn: 'Unlocks the heavy bronze toggle-dart harpoon on any ≥5.0 kg trophy catch across both boat and shore swims—cock, thrust into the shoulder, detach the shaft, and haul in on taut Kevlar rope!'
  },
  {
    id: 'gaff',
    icon: '🪝',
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
    .arm-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 10px; }
    .arm-title-wrap h2 { margin: 0; }
    .arm-sub { font-size: 12.5px; color: var(--ink-3); margin-top: 2px; }
    .arm-wallet { display: inline-flex; align-items: center; gap: 8px; padding: 5px 12px; border-radius: 999px;
      background: rgba(31,32,27,.07); border: 1px solid rgba(31,32,27,.16); font-weight: 600; font-size: 14px; }
    .arm-wallet b { color: #8a5a10; font-variant-numeric: tabular-nums; }
    .arm-maintabs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 5px; border-radius: 12px;
      background: rgba(31,32,27,.08); border: 1px solid rgba(31,32,27,.14); margin-bottom: 10px; }
    .arm-maintab { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
      padding: 9px 12px; border: 0; border-radius: 9px; background: transparent; color: var(--ink-2);
      font-family: var(--serif); font-size: 15.5px; font-weight: 600; cursor: pointer; transition: all .15s ease; }
    .arm-maintab small { font-family: var(--sans); font-size: 11.5px; font-weight: 400; opacity: .78; }
    .arm-maintab:hover { background: rgba(255,255,255,.45); }
    .arm-maintab.on { background: #fbf7ee; color: var(--ink); box-shadow: 0 3px 10px rgba(0,0,0,.10), inset 0 0 0 1.5px rgba(179,58,42,.38); }
    .arm-maintab.on.shop-on { box-shadow: 0 3px 10px rgba(0,0,0,.10), inset 0 0 0 1.5px rgba(45,107,92,.45); }
    .arm-cats { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid rgba(31,32,27,.12); }
    .arm-cat { padding: 5px 12px; border-radius: 999px; border: 1px solid rgba(31,32,27,.18); background: rgba(255,255,255,.42);
      font-family: var(--serif); font-size: 13px; color: var(--ink-2); cursor: pointer; transition: all .14s ease; }
    .arm-cat:hover { background: rgba(255,255,255,.78); }
    .arm-cat.on { background: var(--ink); color: #fbf7ee; border-color: var(--ink); font-weight: 600; }
    .arm-method-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 7px 11px; border-radius: 9px;
      background: rgba(45,107,92,.08); border: 1px solid rgba(45,107,92,.22); margin-bottom: 12px; font-size: 13px; }
    .arm-method-bar > span { font-weight: 600; color: var(--ink-2); }
    .arm-sec { margin: 14px 0 8px; display: flex; align-items: baseline; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
    .arm-sec h3 { margin: 0; font-family: var(--serif); font-size: 16px; color: var(--ink); }
    .arm-sec small { font-size: 12px; color: var(--ink-3); }
    .arm-jump { border: 0; background: none; color: var(--jade); font-size: 12.5px; font-weight: 600; cursor: pointer; text-decoration: underline; padding: 2px 4px; }
    .arm-card-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 9px; }
    .arm-wide-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(275px, 1fr)); gap: 10px; }
    .arm-pill-tag { display: inline-block; font-size: 11px; padding: 1px 7px; border-radius: 8px; background: rgba(45,107,92,.14); color: var(--jade); margin-left: 6px; font-weight: 600; }
    .arm-pill-tag.warn { background: rgba(196,68,48,.14); color: var(--seal); }
    .arm-tune-wrap { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; padding: 10px 12px; border-radius: 8px; background: rgba(255,255,255,.45); border: 1px solid rgba(31,32,27,.12); margin-top: 8px; }
    .arm-tune-svg svg { display: block; max-width: 240px; height: auto; }
    .arm-slider-row { display: flex; align-items: center; gap: 10px; margin: 6px 0; font-size: 13px; }
    .arm-slider-row input[type=range] { flex: 1; max-width: 220px; accent-color: var(--jade); }
  `;
  document.head.appendChild(st);
}

export function openArmory(ui, game, opts = {}) {
  ensureArmoryStyles();
  const h = ui.h;
  let tab = 'mine';
  let cat = 'all';
  if (typeof opts === 'string') {
    if (opts === 'shop' || opts === 'mine') tab = opts;
    else cat = opts;
  } else if (opts && typeof opts === 'object') {
    if (opts.tab === 'shop' || opts.tab === 'mine') tab = opts.tab;
    if (opts.cat) cat = opts.cat;
  }

  let targetMode = METHOD_KEYS.includes(game.modeId) ? game.modeId : 'tai';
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
      ui.toast(Z('金币不足，可先卖鱼、做质检任务或在底部补充金币。', 'Not enough coins.'));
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

    function methodPillSelector() {
      return h('div', { class: 'arm-method-bar' },
        h('span', {}, Z('当前配装目标钓法：', 'Configure method:')),
        h('div', { class: 'seg' }, METHOD_KEYS.map((mk) =>
          h('button', {
            class: mk === targetMode ? 'on' : '',
            onclick: () => { sfx.click(); targetMode = mk; paint(); }
          }, L(MODES[mk]), mk === game.modeId ? (Z(' (当前手持)', ' (Active)')) : ''))));
    }

    function renderRodsSection(box) {
      const modesToShow = cat === 'all' ? [targetMode] : METHOD_KEYS;
      box.append(h('div', { class: 'arm-sec' },
        h('h3', {}, Z('🎣 鱼竿库（竿长与调性硬度）', '🎣 Fishing Rods (Length & Power)')),
        tab === 'mine'
          ? h('button', { class: 'arm-jump', onclick: () => { sfx.click(); tab = 'shop'; cat = 'rods'; paint(); } }, Z('去商店购买新竿/备用竿 →', 'Buy new or spare rods →'))
          : h('small', {}, Z('买下的鱼竿永久入库；若搏巨物崩断或被拖走会消耗一支同调性竿', 'Rods have specific actions; keep spares against monster break-offs'))));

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
            h('div', { class: 'sec' }, `${L(MODES[mk])} · ${Z('竿长选择', 'Length')}`),
            h('div', { class: 'seg tkseg', style: { marginBottom: '8px' } }, g.lens.map((len) =>
              h('button', {
                class: Math.abs(len - curLen) < 0.02 ? 'on' : '',
                onclick: () => { sfx.click(); setGear(mk, { len }); if (mk === game.modeId) refreshLiveRigIfSafe(); paint(); }
              }, `${len.toFixed(len < 1 ? 2 : 1)} m`))));
        } else {
          box.append(h('div', { class: 'sec' }, L(MODES[mk])));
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
            h('div', { class: 's' }, Z(`额定控鱼上限 ≈ ${ratedKg} kg · 库存 ×${isDev ? '∞' : count}`, `Rated ≈ ${ratedKg} kgf · Stock ×${isDev ? '∞' : count}`)),
            h('div', { class: 'row' },
              tab === 'mine'
                ? [
                  h('span', { class: 'price' }, owned ? Z(`持有 ×${isDev ? '∞' : count}`, `Owned ×${isDev ? '∞' : count}`) : Z('已损毁', 'Lost')),
                  owned
                    ? h('button', {
                      class: `btn ${inHand ? '' : 'jade'}`,
                      disabled: inHand,
                      onclick: () => { sfx.click(); setGear(mk, { power: rw.id }); if (mk === game.modeId) refreshLiveRigIfSafe(); paint(); }
                    }, inHand ? Z('当前在用', 'In Hand') : Z('换上此竿', 'Equip'))
                    : h('button', { class: 'btn seal', onclick: () => { tab = 'shop'; cat = 'rods'; paint(); } }, Z('去补买', 'Buy'))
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
                      paint();
                    }
                  }, owned ? Z('再买一支备用', 'Buy Spare') : Z('购买并装备', 'Buy & Equip'))
                ]));
        })));
      }
    }

    function renderLinesAndReelsSection(box) {
      box.append(h('div', { class: 'arm-sec' },
        h('h3', {}, Z('⚙️ 渔轮偏好与主线库', '⚙️ Reels & Main Lines')),
        tab === 'mine'
          ? h('button', { class: 'arm-jump', onclick: () => { sfx.click(); tab = 'shop'; cat = 'lines'; paint(); } }, Z('去商店解锁更高号数主线 →', 'Unlock stronger lines in Shop →'))
          : h('small', {}, Z('细线隐蔽性高更易连竿咬口；粗 PE 线抗巨物冲击但警觉鱼种会挡口', 'Thin line draws more bites; heavy braid holds giants'))));

      if (tab === 'mine') {
        const spotId = (game.spotDef && game.spotDef.id) || 'coast';
        const curReel = ((profile.reelPref || {})[spotId]) || 'spin';
        const curDragFrac = Math.round(((profile.drag && profile.drag[targetMode]) || 0.55) * 100);
        const dragLabel = h('b', {}, `${curDragFrac}%`);
        box.append(
          h('div', { class: 'arm-card-grid', style: { marginBottom: '10px' } },
            ['spin', 'bait'].map((rk) => {
              const rkDef = REEL_KINDS[rk];
              const on = curReel === rk;
              return h('div', { class: `cell ${on ? 'on' : ''}` },
                h('div', { class: 't' }, L(rkDef), on ? h('span', { class: 'arm-pill-tag' }, Z('路亚首选', 'Active')) : null),
                h('div', { class: 's' }, L(rkDef, 'noteZh', 'noteEn')),
                h('div', { class: 'row' },
                  h('span', { class: 'price' }, rk === 'spin' ? '5.6:1 左手摇柄' : '磁力防炸线微物/远投'),
                  h('button', {
                    class: `btn ${on ? '' : 'jade'}`,
                    disabled: on,
                    onclick: () => {
                      sfx.click();
                      profile.reelPref = { ...(profile.reelPref || {}), [spotId]: rk };
                      save();
                      if (game.modeId === 'lure') refreshLiveRigIfSafe();
                      paint();
                    }
                  }, on ? Z('使用中', 'Equipped') : Z('切换此轮', 'Select'))));
            })),
          targetMode !== 'tai' ? h('div', { class: 'arm-slider-row' },
            h('span', {}, Z(`${L(MODES[targetMode])} 默认泄力预设：`, `${L(MODES[targetMode])} Drag Preset:`)),
            h('input', {
              type: 'range', min: 20, max: 85, step: 5, value: curDragFrac,
              oninput: (e) => {
                const f = (+e.target.value) / 100;
                profile.drag = { ...(profile.drag || {}), [targetMode]: f };
                dragLabel.textContent = `${Math.round(f * 100)}%`;
                save();
              }
            }),
            dragLabel) : null);
      }

      const curLine = lineFor(targetMode);
      const maxBreak = LINES[LINES.length - 1].breakKg;
      const linesList = tab === 'mine' ? LINES.filter((l) => isDev || profile.lines[l.id]) : LINES;

      box.append(h('div', { class: 'arm-card-grid' }, linesList.map((l) => {
        const owned = isDev || !!profile.lines[l.id];
        const using = curLine && curLine.id === l.id;
        return h('div', { class: `cell ${using ? 'on' : ''}` },
          h('div', { class: 't' }, L(l), using ? h('span', { class: 'arm-pill-tag' }, L(MODES[targetMode])) : null),
          h('div', { class: 'bars' },
            h('span', {}, Z('拉力', 'Break')), h('span', {}, h('i', { style: { width: `${Math.max(8, Math.sqrt(l.breakKg / maxBreak) * 100)}%` } })),
            h('span', {}, Z('隐蔽', 'Stealth')), h('span', {}, h('i', { class: 'st', style: { width: `${(l.stealth / 1.25) * 100}%` } }))),
          h('div', { class: 's' }, `${l.breakKg} kg · ${lineDiameter(l.id).toFixed(3)} mm · ${Z('飞鱼上限', 'Swing')} ≈ ${liftKgFor(targetMode, l.breakKg).toFixed(1)}kg`),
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
                  paint();
                }
              }, using ? Z('已装上', 'Equipped') : Z(`装到${L(MODES[targetMode])}`, 'Equip'))
              : h('button', {
                class: 'btn seal',
                onclick: () => spendCoins(l.price, () => {
                  profile.lines[l.id] = true;
                  profile.line[targetMode] = l.id;
                  if (targetMode === game.modeId) refreshLiveRigIfSafe();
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
          h('h3', {}, Z('🪝 鱼钩号数、浮漂配色与调漂台', '🪝 Hooks, Floats & Float Tuning')),
          h('small', {}, Z('全号数锻造鱼钩免费随心换；台钓调几目钓几目直接在此实时微调', 'All forged hook sizes included; tune float buoyancy inline'))),
        h('div', { class: 'sec' }, `${L(MODES[targetMode])} · ${Z('鱼钩号数（小钩通杀易拉直 · 大钩专攻巨物防小鱼闹窝）', 'Hook Size')}`),
        h('div', { class: 'arm-card-grid' }, g.hooks.map((x) => {
          const on = hk.id === x.id;
          return h('div', { class: `cell ${on ? 'on' : ''}` },
            h('div', { class: 't' }, L(x), on ? h('span', { class: 'arm-pill-tag' }, Z('当前钩号', 'Active')) : null),
            h('div', { class: 's' }, x.sabiki
              ? Z('六本闪光袖钩串钩：专钓小饵鱼直接进活饵桶，遇大鱼秒拉直', '6-hook sabiki rig for catching live baitfish into bucket')
              : Z(`适钓体重：${x.min < 0.05 ? '0.02' : x.min} – ${x.max} kg`, `Target weight: ${x.min}–${x.max} kg`)),
            h('div', { class: 'row' },
              h('span', { class: 'price' }, Z('钓具箱常备', 'Standard')),
              h('button', {
                class: `btn ${on ? '' : 'jade'}`,
                disabled: on,
                onclick: () => { sfx.click(); setGear(targetMode, { hook: x.id }); if (targetMode === game.modeId) refreshLiveRigIfSafe(); paint(); }
              }, on ? Z('已绑好', 'Tied On') : Z('换此号钩', 'Tie On'))));
        })));

      // Float skins + inline interactive SVG float tuning (调几目 · 钓几目)
      const tn = profile.floatTune || (profile.floatTune = { tiao: 4, diao: 2 });
      const COLS = ['#f03a2a', '#f03a2a', '#141414', '#e8f040', '#e8f040', '#141414', '#f03a2a', '#f03a2a', '#141414', '#e8f040'];
      const drawFloatSvg = () => {
        const segH = 12, W = 230, top = 14;
        const colOne = (x, show, label) => {
          let s = `<g transform="translate(${x},0)">`;
          for (let i = 0; i < 10; i++) s += `<rect x="-5" y="${top + i * segH}" width="10" height="${segH}" fill="${COLS[i]}" stroke="#2a2a2a" stroke-width=".5"/>`;
          s += `<path d="M-5 ${top + 10 * segH} C -13 ${top + 10 * segH + 22}, -8 ${top + 10 * segH + 60}, 0 ${top + 10 * segH + 70} C 8 ${top + 10 * segH + 60}, 13 ${top + 10 * segH + 22}, 5 ${top + 10 * segH}" fill="#d8b878" stroke="#5a4a2a"/>`;
          const wl = top + show * segH;
          s += `<rect x="-46" y="${wl}" width="92" height="${232 - wl}" fill="rgba(58,124,108,.32)"/><line x1="-46" x2="46" y1="${wl}" y2="${wl}" stroke="#2d6b5c" stroke-width="1.8"/>`;
          s += `<text x="0" y="226" text-anchor="middle" font-size="12" fill="#3a3a32">${label}</text></g>`;
          return s;
        };
        return `<svg viewBox="0 0 ${W} 236" width="${W}" height="236">${colOne(60, tn.tiao, Z(`空钩调 ${tn.tiao} 目`, `Set ${tn.tiao}`))}${colOne(170, tn.diao, Z(`挂饵钓 ${tn.diao} 目`, `Fish ${tn.diao}`))}</svg>`;
      };
      const diff = tn.tiao - tn.diao;
      const tuneNote = diff >= 4
        ? Z('当前偏钝：双饵稳稳躺底（跑铅/躺底），专攻鲤鱼青鱼等谨慎巨物，滤除小杂鱼碎口。', 'Dull rig: baits rest firmly on bottom for wary trophy carp.')
        : diff <= 1
          ? Z('当前极灵：双饵轻触底或微悬浮，鲫鱼翘嘴轻吸即出干脆顿口！', 'Sensitive rig: crisp drop signals on light crucian & culter bites.')
          : Z('当前灵钝适中（经典调四钓二）：一饵触底一饵轻托，大小兼顾最稳健。', 'Balanced classic rig: one bait touching bottom, versatile for all species.');

      box.append(
        h('div', { class: 'sec' }, Z('台钓漂尾配色与内嵌调漂台', 'Float Tail Skin & Buoyancy Tuning')),
        h('div', { class: 'seg tkseg', style: { marginBottom: '8px' } }, FLOAT_SKINS.map((s) => {
          const hex = (c) => '#' + c.toString(16).padStart(6, '0');
          const sw = h('span', { class: 'fskin' }, ...Array.from({ length: 6 }, (_, i) => h('i', { style: { background: hex(i % 2 ? s.b : s.a) } })));
          const on = (profile.settings.floatSkin || 'ry') === s.id;
          return h('button', {
            class: on ? 'on' : '',
            onclick: () => { sfx.click(); profile.settings.floatSkin = s.id; save(); if (game.modeId === 'tai') refreshLiveRigIfSafe(); paint(); }
          }, sw, h('b', {}, L(s)));
        })),
        h('div', { class: 'arm-tune-wrap' },
          h('div', { class: 'arm-tune-svg', html: drawFloatSvg() }),
          h('div', { style: { flex: '1', minWidth: '210px' } },
            h('div', { class: 'arm-slider-row' },
              h('span', {}, Z('修剪铅皮（调目）：', 'Trim Lead (Set):')),
              h('button', { class: 'btn sm', onclick: () => { sfx.click(); tn.tiao = Math.max(1, tn.tiao - 1); save(); refreshLiveRigIfSafe(); paint(); } }, '−'),
              h('b', {}, `${tn.tiao} ${Z('目', 'bands')}`),
              h('button', { class: 'btn sm', onclick: () => { sfx.click(); tn.tiao = Math.min(8, tn.tiao + 1); save(); refreshLiveRigIfSafe(); paint(); } }, '+')),
            h('div', { class: 'arm-slider-row' },
              h('span', {}, Z('上推浮漂（钓目）：', 'Slide Float (Fish):')),
              h('button', { class: 'btn sm', onclick: () => { sfx.click(); tn.diao = Math.max(0, tn.diao - 1); save(); refreshLiveRigIfSafe(); paint(); } }, '−'),
              h('b', {}, `${tn.diao} ${Z('目', 'bands')}`),
              h('button', { class: 'btn sm', onclick: () => { sfx.click(); tn.diao = Math.min(6, tn.diao + 1); save(); refreshLiveRigIfSafe(); paint(); } }, '+')),
            h('p', { class: 'note', style: { margin: '6px 0 0' } }, tuneNote))));
    }

    function renderLuresAndFliesSection(box) {
      box.append(h('div', { class: 'arm-sec' },
        h('h3', {}, Z('🐟 路亚拟饵、远海水面系与溪流飞蝇', '🐟 Lures, Sea Plugs & Stream Flies')),
        tab === 'mine'
          ? h('button', { class: 'arm-jump', onclick: () => { sfx.click(); tab = 'shop'; cat = 'lures'; paint(); } }, Z('去商店解锁全套全息拟饵与毛钩 →', 'Buy more lures & flies in Shop →'))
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
                  onclick: () => { sfx.click(); profile.lure = b.id; save(); if (game.modeId === 'lure') refreshLiveRigIfSafe(); paint(); }
                }, using ? Z('装备中', 'Equipped') : Z('挂上此饵', 'Equip'))
                : h('button', {
                  class: 'btn seal',
                  onclick: () => spendCoins(b.price, () => {
                    profile.lures[b.id] = true;
                    profile.lure = b.id;
                    if (game.modeId === 'lure') refreshLiveRigIfSafe();
                    paint();
                  })
                }, Z('购买并挂上', 'Buy & Equip'))));
        })));

      // Offshore topwater plug preference
      if (tab === 'mine') {
        const curTop = profile.seaTopLure === 'pencil' ? 'pencil' : 'popper';
        box.append(
          h('div', { class: 'sec' }, Z('远海水面系巨物饵（海鸟饵球专攻）', 'Offshore Topwater Plugs')),
          h('div', { class: 'seg tkseg', style: { marginBottom: '8px' } },
            [['popper', Z('16cm 撞水巨物波爬（大水花诱金枪）', '16cm GT/Tuna Chugger Popper')],
             ['pencil', Z('19cm 沙丁全息铅笔（之字走狗诱黄条鰤）', '19cm Sardine Stickbait Pencil')]].map(([id, label]) =>
              h('button', {
                class: curTop === id ? 'on' : '',
                onclick: () => { sfx.click(); profile.seaTopLure = id; save(); if (game.modeId === 'sea') refreshLiveRigIfSafe(); paint(); }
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
                  onclick: () => { sfx.click(); profile.fly = f.id; save(); if (game.modeId === 'fly') refreshLiveRigIfSafe(); paint(); }
                }, using ? Z('装备中', 'Equipped') : Z('换上毛钩', 'Equip'))
                : h('button', {
                  class: 'btn seal',
                  onclick: () => spendCoins(f.price, () => {
                    profile.flies = { ...(profile.flies || {}), [f.id]: true };
                    profile.fly = f.id;
                    if (game.modeId === 'fly') refreshLiveRigIfSafe();
                    paint();
                  })
                }, Z('购买并绑上', 'Buy & Tie'))));
        })));
    }

    function renderBaitsAndBucketSection(box) {
      box.append(h('div', { class: 'arm-sec' },
        h('h3', {}, Z('🪱 台钓饵料、鲜活饵鱼桶与窝料补给', '🪱 Baits, Live-Bait Bucket & Chum')),
        tab === 'mine'
          ? h('button', { class: 'arm-jump', onclick: () => { sfx.click(); tab = 'shop'; cat = 'baits'; paint(); } }, Z('去商店买鲜活饵鱼/海鲜/窝料 →', 'Buy live bait, market seafood & chum →'))
          : h('small', {}, Z('大饵引巨物：活泥鳅钓鳜鱼黑鱼，活竹荚鱼/沙丁鱼远海专钓金枪石斑', 'Live baitfish draw apex predators in fresh & offshore waters'))));

      // 1. Standard Tai / Ice Baits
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
                    paint();
                  })
                }, Z('购买并挂钩', 'Buy & Use'))));
        })));

      // 2. Inline Live-Bait Bucket (Mine) OR Live-Bait & Seafood Market (Shop)
      if (tab === 'mine') {
        const rows = baitBucket.list();
        const activeLive = profile.liveBait;
        box.append(
          h('div', { class: 'sec', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' } },
            h('span', {}, Z(`🪣 随身活饵增氧桶（共 ${baitBucket.total()} 尾鲜活）`, `🪣 Aerated Live-Bait Bucket (${baitBucket.total()} live)`)),
            h('div', { style: { display: 'inline-flex', gap: '6px' } },
              rows.length > 0 && h('button', { class: 'btn sm jade', onclick: () => { sfx.click(); baitBucket.stir(); ui.toast(Z('已免费换水增氧，桶内活饵活力恢复 100%！', 'Fresh water added: bait vigor 100%!')); paint(); } }, Z('💧 免费换水增氧', '💧 Refresh Water')),
              activeLive && h('button', { class: 'btn sm', onclick: () => { sfx.click(); profile.liveBait = null; save(); refreshLiveRigIfSafe(); paint(); } }, Z('摘下活饵改用普通饵', 'Switch to normal bait')))));

        if (!rows.length) {
          box.append(h('div', { class: 'cell', style: { marginBottom: '8px' } },
            h('div', { class: 's' }, Z('活饵桶目前空着。你可以换上「串钩·六本」自己钓小鱼入桶，或点右侧直接买一袋鲜活泥鳅/活虾/竹荚鱼！', 'Your live bucket is empty. Catch baitfish with a Sabiki rig or buy a live bag in the Shop tab!')),
            h('div', { class: 'row', style: { marginTop: '6px' } },
              h('span'),
              h('button', { class: 'btn seal', onclick: () => { sfx.click(); tab = 'shop'; cat = 'baits'; paint(); } }, Z('去买一袋活饵 →', 'Buy Live Bait →')))));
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
                h('span', {}, h('i', { style: { width: `${Math.round(r.life * 100)}%`, background: r.life < 0.4 ? 'var(--seal)' : '#48b884' } }))),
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
                    paint();
                  }
                }, on ? Z('摘下活饵', 'Unhook') : Z('挂上鱼钩', 'Hook Live'))));
          })));
        }

        // Consumables stock summary in Mine
        box.append(
          h('div', { class: 'sec' }, Z('消耗品库存', 'Consumables in Bag')),
          h('div', { class: 'arm-card-grid' },
            h('div', { class: 'cell' },
              h('div', { class: 't' }, Z('秘制打窝料', 'Groundbait Chum')),
              h('div', { class: 's' }, Z(`当前持有：${profile.chum || 0} 团（水边点右侧「打窝」聚鱼提口）`, `Stock: ${profile.chum || 0} balls`)),
              h('div', { class: 'row' }, h('span'), h('button', { class: 'btn', onclick: () => { sfx.click(); tab = 'shop'; cat = 'baits'; paint(); } }, Z('补充窝料', 'Buy More')))),
            h('div', { class: 'cell' },
              h('div', { class: 't' }, Z('深水雷管', 'Dynamite')),
              h('div', { class: 's' }, Z(`当前持有：${profile.dynamite || 0} 支（通过右侧「质检台」判卡免费奖励获取）`, `Stock: ${profile.dynamite || 0} sticks (earned at Review Desk)`)))));
      } else {
        // Shop Tab: Live Bait Bags + Seafood Market + Chum Packs + Coin Topups
        box.append(
          h('div', { class: 'sec' }, Z('🪣 鲜活饵鱼与活虾（买下直接进随身增氧饵桶）', '🪣 Live Baitfish & Prawns')),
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
                  onclick: () => spendCoins(1500, () => { profile.chum = (profile.chum || 0) + 10; paint(); })
                }, Z('买 10 团', 'Buy ×10')))),
            ...TOPUPS.map((tp) => h('div', { class: 'cell' },
              h('div', { class: 't' }, `¥${tp.yuan} ${Z('钓资补给包', 'Angler Pack')}`),
              h('div', { class: 's' }, `+${fmt(tp.coins)} ${Z('金币（模拟免付秒到账）', 'Coins (Instant Free Sim)')}`),
              h('div', { class: 'row' },
                h('span', { class: 'price' }, Z('模拟补给', 'Free Sim')),
                h('button', {
                  class: 'btn jade',
                  onclick: () => { profile.coins = (profile.coins || 0) + tp.coins; save(); sfx.coin && sfx.coin(); if (ui.refresh) ui.refresh(); paint(); }
                }, `+${fmt(tp.coins)}`))))));
      }
    }

    function renderLandingGearSection(box) {
      const cur = (profile.settings && profile.settings.landingGear) || 'auto';
      box.append(
        h('div', { class: 'arm-sec' },
          h('h3', {}, Z('🔱 重型起鱼利器（青铜脱镖鱼叉 · 316海钓搭钩 · 自适应抄网）', '🔱 Landing Weapons (Harpoon · 316 Sea Gaff · Adaptive Net)')),
          h('small', {}, Z('全套三大起鱼重器均已为您免费配齐入库！可在此自由指定大鱼翻白后按【空格】使用的起鱼器械', 'All 3 landing rigs unlocked! Choose how big fish are landed on Space'))),
        h('div', { class: 'arm-wide-grid' }, LANDING_MODES.map((item) => {
          const on = cur === item.id;
          return h('div', { class: `cell ${on ? 'on' : ''}` },
            h('div', { class: 't' }, `${item.icon} ${Z(item.zh, item.en)}`, on ? h('span', { class: 'arm-pill-tag' }, Z('当前启用', 'Active')) : null),
            h('div', { class: 's', style: { fontWeight: '600', color: 'var(--ink-2)', marginTop: '3px' } }, Z(item.specZh, item.specEn)),
            h('div', { class: 's', style: { marginTop: '4px' } }, Z(item.descZh, item.descEn)),
            h('div', { class: 'row', style: { marginTop: '8px' } },
              h('span', { class: 'price' }, Z('已配齐入库', 'Unlocked')),
              h('button', {
                class: `btn ${on ? '' : 'seal'}`,
                disabled: on,
                onclick: () => {
                  sfx.click();
                  profile.settings.landingGear = item.id;
                  save();
                  ui.toast(Z(`已切换起鱼策略为：${item.zh}`, `Landing gear set to: ${item.en}`));
                  paint();
                }
              }, on ? Z('正在使用', 'Selected') : Z('启用此方案', 'Select'))));
        })));
    }

    function paint() {
      root.innerHTML = '';
      const spotLabel = game.spotDef ? L(game.spotDef) : Z('未进图', 'Menu');
      const modeLabel = MODES[game.modeId] ? L(MODES[game.modeId]) : '';
      const coinTxt = isDev && profile.coins >= 99999999 ? '∞' : fmt(profile.coins);

      // Header
      root.append(
        h('div', { class: 'arm-head' },
          h('div', { class: 'arm-title-wrap' },
            h('h2', {}, Z('渔具中心', 'Tackle & Shop')),
            h('div', { class: 'arm-sub' }, Z(`当前钓位：${spotLabel}${modeLabel ? ` · ${modeLabel}` : ''} · 全钓法竿/线/钩/漂/饵/活饵桶/鱼叉一站式配齐`, `Current: ${spotLabel}${modeLabel ? ` · ${modeLabel}` : ''} · All gear & shop in one place`))),
          h('div', { class: 'arm-wallet' },
            h('span', {}, Z('持有金币', 'Coins')),
            h('b', {}, coinTxt),
            !isDev && h('button', { class: 'btn sm jade', onclick: () => { sfx.click(); tab = 'shop'; cat = 'baits'; paint(); } }, Z('+ 补给', '+ Coins')))),

        // Primary 2-Tab Switcher: [我的渔具] vs [渔具商店]
        h('div', { class: 'arm-maintabs', role: 'tablist' },
          h('button', {
            class: `arm-maintab ${tab === 'mine' ? 'on' : ''}`,
            role: 'tab',
            'aria-selected': tab === 'mine' ? 'true' : 'false',
            onclick: () => { if (tab !== 'mine') { sfx.click(); tab = 'mine'; paint(); } }
          },
            h('span', {}, Z('🎒 我的渔具', '🎒 My Gear')),
            h('small', {}, Z('已拥有装备 · 跨钓法一键配装与调漂', 'Owned tackle · Equip & tune across all methods'))),
          h('button', {
            class: `arm-maintab ${tab === 'shop' ? 'on shop-on' : ''}`,
            role: 'tab',
            'aria-selected': tab === 'shop' ? 'true' : 'false',
            onclick: () => { if (tab !== 'shop') { sfx.click(); tab = 'shop'; paint(); } }
          },
            h('span', {}, Z('🏪 渔具商店', '🏪 Tackle Shop')),
            h('small', {}, Z('全品类采购 · 买完即刻自动装备', 'Buy rods, lines, lures, live bait & chum')))),

        // 7 Category Filter Pills (persists seamlessly across both tabs!)
        h('div', { class: 'arm-cats', role: 'tablist' }, CATEGORIES.map(([cid, zhLbl, enLbl]) =>
          h('button', {
            class: `arm-cat ${cat === cid ? 'on' : ''}`,
            onclick: () => { sfx.click(); cat = cid; paint(); }
          }, Z(zhLbl, enLbl)))));

      if (['all', 'rods', 'lines', 'hooks'].includes(cat)) {
        root.append(methodPillSelector());
      }

      const content = h('div', { class: 'arm-content' });
      root.append(content);

      if (cat === 'all' || cat === 'landing') renderLandingGearSection(content);
      if (cat === 'all' || cat === 'rods') renderRodsSection(content);
      if (cat === 'all' || cat === 'lines') renderLinesAndReelsSection(content);
      if (cat === 'all' || cat === 'hooks') renderHooksAndFloatSection(content);
      if (cat === 'all' || cat === 'lures') renderLuresAndFliesSection(content);
      if (cat === 'all' || cat === 'baits') renderBaitsAndBucketSection(content);

      root.append(h('div', { class: 'row', style: { marginTop: '16px', justifyContent: 'flex-end' } },
        h('button', { class: 'btn seal', onclick: () => close() }, Z('完成配装', 'Done'))));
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
