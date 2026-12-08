/* Courtyard Izakaya / Fish Bistro management side-mode.
   Pure DOM + SVG overlay only: no extra WebGL work, no scene mutation, and no fish are consumed. */

import { SPECIES } from './content_slimshi.js';
import { profile, save, sellValue, makeFish } from './profile_slimshi.js';
import { DISH, dishesFor, dishBuffOf, dishName } from './dishes_slimshi.js';
import {
  dishCardUrl,
  buffEmblemUrl,
  NIGHT_BISTRO_SIGNBOARD_URL,
  NIGHT_BISTRO_LANTERNS_URL
} from './customtex_slimshi.js';
import { baitBucket } from './bait_slimshi.js';
import { sfx, initAudio } from './audio_slimshi.js';

const STYLE_ID = 'fida-izakaya-slimshi-style';
const COURSE_ORDER = ['appetizer', 'main', 'soup'];

const COURSE_META = {
  appetizer: { icon: '🥢', zh: '前菜', en: 'Appetizer', dishIds: ['cishen', 'qingzheng', 'shanbei'] },
  main: { icon: '🔥', zh: '主菜', en: 'Main', dishIds: ['hongshao', 'songshu', 'suancai', 'xiangjian', 'kaoyu', 'youmen'] },
  soup: { icon: '🍲', zh: '汤品', en: 'Soup', dishIds: ['yutang'] }
};

const LEVELS = [
  { level: 1, need: 0, zh: '一星水岸茶寮', en: '1-Star Waterside Tea Bar' },
  { level: 2, need: 60, zh: '二星月汀小灶', en: '2-Star Moonlit Waterside Kitchen' },
  { level: 3, need: 160, zh: '三星乌篷夜席', en: '3-Star Night Boat Supper Hall' },
  { level: 4, need: 320, zh: '四星临河名庖', en: '4-Star Riverside Master Table' },
  { level: 5, need: 560, zh: '五星江南第一鲜庄', en: '5-Star Finest House of Jiangnan' }
];

const REWARD_DEFS = [
  {
    id: 'masterChum',
    level: 2,
    icon: '🧺',
    zh: '秘制大师窝料',
    en: 'Master Chum Basket',
    noteZh: '少量赠礼，不破坏平衡。',
    noteEn: 'A tiny practical gift, kept balance-safe.'
  },
  {
    id: 'liveBaitBox',
    level: 4,
    icon: '🪣',
    zh: '稀有鲜活饵鱼礼盒',
    en: 'Rare Live-Bait Gift Box',
    noteZh: '小份海饵礼盒，直接送入增氧饵桶。',
    noteEn: 'A small saltwater bait pack delivered to the aerated bucket.'
  },
  {
    id: 'shopkeeperBadge',
    level: 5,
    icon: '🎖️',
    zh: '渔庄掌柜徽记',
    en: 'Bistro Steward Crest',
    noteZh: '雅致收藏向头衔，不增加实战数值。',
    noteEn: 'A purely cosmetic title and crest.'
  }
];

const GUEST_POOLS = {
  appetizer: [
    {
      id: 'su-elder',
      nameZh: '苏老先生',
      nameEn: 'Elder Su',
      prefZh: '喜清淡本味河鲜',
      prefEn: 'Prefers light freshwater sweetness',
      school: 'calm',
      water: 'fresh',
      likes: ['qingzheng', 'cishen'],
      finishZh: '轻轻一蒸一切，才见江南水气',
      finishEn: 'Light hands reveal the river at its finest'
    },
    {
      id: 'gu-seamstress',
      nameZh: '顾娘子',
      nameEn: 'Madam Gu',
      prefZh: '爱刀工清雅与盘面留白',
      prefEn: 'Loves elegant knife work and clean plating',
      school: 'luck',
      water: 'salt',
      likes: ['cishen', 'shanbei'],
      finishZh: '刀口齐，心气也静下来',
      finishEn: 'Precise cuts settle the mind as well'
    },
    {
      id: 'ajiu-storyteller',
      nameZh: '评弹阿九',
      nameEn: 'Ajiu the Balladeer',
      prefZh: '偏爱开胃小碟与鲜口起调',
      prefEn: 'Enjoys bright starters that open the night',
      school: 'calm',
      water: 'fresh',
      likes: ['qingzheng', 'shanbei'],
      finishZh: '这一口起调，后面的夜色都顺了',
      finishEn: 'This first bite sets the whole night in tune'
    }
  ],
  main: [
    {
      id: 'lin-merchant',
      nameZh: '海商林掌柜',
      nameEn: 'Merchant Lin',
      prefZh: '慕远海刺身重肴与香煎排面',
      prefEn: 'Seeks bold sea flavors and pan-seared elegance',
      school: 'bounty',
      water: 'salt',
      likes: ['youmen', 'xiangjian', 'kaoyu'],
      finishZh: '酱香和海风一齐压上来，才算过瘾',
      finishEn: 'It needs sauce and sea wind together to satisfy'
    },
    {
      id: 'yan-boatman',
      nameZh: '严伯',
      nameEn: 'Old Yan',
      prefZh: '好炭火酱香、酸汤与夜酒下肴',
      prefEn: 'Loves charcoal, red braise, and tangy hot broth',
      school: 'power',
      water: 'fresh',
      likes: ['hongshao', 'suancai', 'kaoyu'],
      finishZh: '夜里就该有这股火气，才镇得住酒',
      finishEn: 'A night dish needs this heat to stand with the wine'
    },
    {
      id: 'shen-younglord',
      nameZh: '沈二爷',
      nameEn: 'Young Lord Shen',
      prefZh: '讲究花刀排场与黄油回甘',
      prefEn: 'Wants banquet spectacle up front and sweet richness',
      school: 'bounty',
      water: 'fresh',
      likes: ['songshu', 'xiangjian', 'hongshao'],
      finishZh: '有排场，也有回甘，这桌算立住了',
      finishEn: 'Grand and graceful: that makes a table memorable'
    }
  ],
  soup: [
    {
      id: 'night-scholar',
      nameZh: '夜归书生',
      nameEn: 'Late Scholar',
      prefZh: '求一碗暖胃浓白鲜汤',
      prefEn: 'Just wants a warming milky broth',
      school: 'calm',
      water: 'fresh',
      likes: ['yutang'],
      finishZh: '汤白而不腻，正好暖醒今夜倦意',
      finishEn: 'Milky yet clean: exactly what the road home needed'
    },
    {
      id: 'xu-apothecary',
      nameZh: '许药师',
      nameEn: 'Apothecary Xu',
      prefZh: '重润口回鲜与汤气',
      prefEn: 'Values aroma, softness, and a long fresh finish',
      school: 'calm',
      water: 'fresh',
      likes: ['yutang'],
      finishZh: '这汤气一提，整个人都缓了下来',
      finishEn: 'The steam alone eases the body before the sip lands'
    },
    {
      id: 'old-watchman',
      nameZh: '更夫老周',
      nameEn: 'Watchman Zhou',
      prefZh: '夜巡后只认一口热汤',
      prefEn: 'After a night round, only hot soup matters',
      school: 'calm',
      water: 'fresh',
      likes: ['yutang'],
      finishZh: '巡街一夜回来，就盼这一碗',
      finishEn: 'After a whole night on watch, this is the bowl you hope for'
    }
  ]
};

const TRIAL_STOCK = [
  { id: 'seabream', q: 92 },
  { id: 'mandarin', q: 94 },
  { id: 'crucian', q: 84 },
  { id: 'prawn', q: 88 },
  { id: 'scallop', q: 86 }
];

const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
};

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const zhNow = () => profile.settings.lang !== 'en';
const tr = (zh, en) => (zhNow() ? zh : en);
const fmt = (n) => Math.round(n).toLocaleString(zhNow() ? 'zh-CN' : 'en-US');

function speciesName(id) {
  const sp = SPECIES[id];
  if (!sp) return id || '';
  return zhNow() ? sp.zh : sp.en;
}

function fishName(c) {
  return speciesName(c && c.id);
}

function isSaltwater(c) {
  const sp = c && SPECIES[c.id];
  return !!(sp && sp.where && (sp.where.coast || sp.where.harbor));
}

function defaultState() {
  return {
    v: 1,
    reputation: 0,
    openCount: 0,
    night: 1,
    starsBest: 0,
    badgeTitle: '',
    menu: { appetizer: null, main: null, soup: null },
    guests: null,
    complimentaryStock: [],
    claimedRewards: {},
    serviceLog: [],
    lastResult: null
  };
}

function ensureState() {
  const cur = profile.izakaya && typeof profile.izakaya === 'object' ? profile.izakaya : {};
  const base = defaultState();
  profile.izakaya = {
    ...base,
    ...cur,
    menu: { ...base.menu, ...(cur.menu || {}) },
    guests: cur.guests && typeof cur.guests === 'object' ? cur.guests : null,
    complimentaryStock: Array.isArray(cur.complimentaryStock) ? cur.complimentaryStock : [],
    claimedRewards: cur.claimedRewards && typeof cur.claimedRewards === 'object' ? cur.claimedRewards : {},
    serviceLog: Array.isArray(cur.serviceLog) ? cur.serviceLog.slice(0, 8) : [],
    lastResult: cur.lastResult && typeof cur.lastResult === 'object' ? cur.lastResult : null
  };
  return profile.izakaya;
}

function getLevelInfo(rep) {
  let cur = LEVELS[0];
  let next = null;
  for (let i = 0; i < LEVELS.length; i += 1) {
    if (rep >= LEVELS[i].need) cur = LEVELS[i];
    if (rep < LEVELS[i].need) {
      next = LEVELS[i];
      break;
    }
  }
  const curIdx = LEVELS.findIndex((x) => x.level === cur.level);
  if (!next) next = LEVELS[curIdx + 1] || null;
  const progress = next
    ? clamp((rep - cur.need) / Math.max(1, next.need - cur.need), 0, 1)
    : 1;
  return { ...cur, next, progress };
}

function generateGuests(night = 1) {
  const set = {};
  COURSE_ORDER.forEach((course, idx) => {
    const pool = GUEST_POOLS[course];
    const pick = pool[(Math.max(1, night) + idx - 1) % pool.length];
    set[course] = { ...pick, course };
  });
  return set;
}

function ensureGuests(st) {
  const valid = st.guests && COURSE_ORDER.every((course) => st.guests[course]);
  if (!valid) st.guests = generateGuests(st.night || 1);
  return st.guests;
}

function pondEntries() {
  return (profile.aquarium || [])
    .map((c, idx) => ({ catch: c, idx }))
    .filter((x) => x.catch && x.catch.kind === 'fish' && !x.catch.guarded && SPECIES[x.catch.id])
    .map(({ catch: c, idx }) => ({
      source: 'pond',
      sourceIndex: idx,
      key: `pond:${idx}:${c.id}:${c.at || 0}`,
      label: tr('私家鱼塘', 'Courtyard Pond'),
      catch: c
    }))
    .sort((a, b) => (b.catch.q || 0) - (a.catch.q || 0) || (b.catch.weightKg || 0) - (a.catch.weightKg || 0));
}

function giftEntries(st) {
  return (st.complimentaryStock || [])
    .map((c, idx) => ({ catch: c, idx }))
    .filter((x) => x.catch && x.catch.kind === 'fish' && SPECIES[x.catch.id])
    .map(({ catch: c, idx }) => ({
      source: 'gift',
      sourceIndex: idx,
      key: `gift:${idx}:${c.id}:${c.at || 0}`,
      label: tr('开业赠鲜', 'Opening Gift'),
      catch: c
    }))
    .sort((a, b) => (b.catch.q || 0) - (a.catch.q || 0));
}

function allEntries(st) {
  return [...pondEntries(), ...giftEntries(st)];
}

function getSelection(st, courseId, entries) {
  const sel = st.menu && st.menu[courseId];
  if (!sel || !sel.entryKey || !sel.dishId) return null;
  const entry = entries.find((x) => x.key === sel.entryKey);
  const dish = DISH[sel.dishId];
  if (!entry || !dish) return null;
  return { entry, dish };
}

function sanitizeMenu(st, entries) {
  let dirty = false;
  for (const courseId of COURSE_ORDER) {
    if (!getSelection(st, courseId, entries) && st.menu[courseId]) {
      st.menu[courseId] = null;
      dirty = true;
    }
  }
  if (dirty) save();
}

function optionScore(courseId, c, dish) {
  const buff = dishBuffOf(dish.id, c, { potency: 1 });
  let score = (c.q || 0) + (c.rarity || 0) * 8 + (sellValue(c) || 0) / 20;
  if (courseId === 'appetizer') score += buff.kind === 'luck' ? 22 : (buff.kind === 'calm' ? 14 : 6);
  if (courseId === 'main') score += buff.kind === 'power' || buff.kind === 'bounty' ? 24 : 10;
  if (courseId === 'main') score += Math.min(30, (c.weightKg || 0) * 4);
  if (courseId === 'soup') score += dish.id === 'yutang' ? 36 : 0;
  if (courseId === 'soup') score += Math.max(0, 14 - Math.abs((c.weightKg || 0) - 1.6) * 6);
  return score;
}

function courseOptions(st, courseId) {
  const allow = new Set(COURSE_META[courseId].dishIds);
  return allEntries(st)
    .flatMap((entry) => dishesFor(entry.catch, null, entry.catch.look)
      .filter((dish) => allow.has(dish.id))
      .map((dish) => ({
        entry,
        dish,
        score: optionScore(courseId, entry.catch, dish)
      })))
    .sort((a, b) => b.score - a.score || (b.entry.catch.q || 0) - (a.entry.catch.q || 0))
    .slice(0, 8);
}

function seedTrialStock(st) {
  const existing = new Set((st.complimentaryStock || []).map((x) => x && x.id).filter(Boolean));
  const added = [];
  st.complimentaryStock = st.complimentaryStock || [];
  for (const spec of TRIAL_STOCK) {
    if (existing.has(spec.id)) continue;
    const sp = SPECIES[spec.id];
    if (!sp) continue;
    const c = makeFish(spec.id, sp, spec.q);
    c.izkGift = true;
    c.izkGiftAt = Date.now();
    st.complimentaryStock.push(c);
    added.push(c);
  }
  if (added.length) save();
  return added;
}

function autoCurate(st, { seedIfNeeded = false, overwrite = false } = {}) {
  if (seedIfNeeded) {
    const before = COURSE_ORDER.every((courseId) => courseOptions(st, courseId).length > 0);
    if (!before) seedTrialStock(st);
  }
  const entries = allEntries(st);
  sanitizeMenu(st, entries);
  const used = new Set();
  let changed = false;
  for (const courseId of COURSE_ORDER) {
    if (!overwrite && getSelection(st, courseId, entries)) {
      used.add(st.menu[courseId].entryKey);
      continue;
    }
    const opts = courseOptions(st, courseId);
    const pick = opts.find((x) => !used.has(x.entry.key)) || opts[0];
    if (!pick) continue;
    st.menu[courseId] = { entryKey: pick.entry.key, dishId: pick.dish.id };
    used.add(pick.entry.key);
    changed = true;
  }
  if (changed) save();
  return changed;
}

function pendingRewards(st) {
  const lv = getLevelInfo(st.reputation || 0).level;
  return REWARD_DEFS.filter((r) => lv >= r.level && !st.claimedRewards[r.id]);
}

function dishLabel(dish, c) {
  const sp = SPECIES[c && c.id];
  return dishName(dish, c, zhNow() ? 'zh' : 'en', sp ? sp.zh : '', sp ? sp.en : '', c && c.look);
}

function rewardClaim(st, rewardId) {
  if (st.claimedRewards[rewardId]) return null;
  let msg = '';
  if (rewardId === 'masterChum') {
    profile.chum = (profile.chum || 0) + 4;
    msg = tr('已领秘制大师窝料 ×4。', 'Claimed Master Chum x4.');
  } else if (rewardId === 'liveBaitBox') {
    baitBucket.add('horsemackerel', 2);
    baitBucket.add('mackerel', 1);
    msg = tr('稀有鲜活饵鱼礼盒已送入增氧饵桶。', 'Rare live bait box sent to the aerated bucket.');
  } else if (rewardId === 'shopkeeperBadge') {
    st.badgeTitle = tr('渔庄掌灯掌柜', 'Lantern Steward');
    msg = tr('已佩得「渔庄掌灯掌柜」徽记。', 'The Lantern Steward crest is now yours.');
  }
  st.claimedRewards[rewardId] = Date.now();
  save();
  return msg;
}

function guestQuote(guest, ctx) {
  const dish = dishLabel(ctx.dish, ctx.entry.catch);
  const fish = fishName(ctx.entry.catch);
  if (zhNow()) {
    if (ctx.score >= 4.7) return `“${dish}把${fish}的鲜气稳稳托住了，${guest.finishZh}。”`;
    if (ctx.score >= 4.2) return `“${dish}很对今夜的口，吃得出你挑鱼的眼力。”`;
    return `“${dish}底子不错，若鲜度再抬一截，会更合我意。”`;
  }
  if (ctx.score >= 4.7) return `"${dish} holds ${fish} beautifully. ${guest.finishEn}."`;
  if (ctx.score >= 4.2) return `"${dish} suits the night well. You clearly know how to pick your fish."`;
  return `"${dish} has promise. A touch more freshness and it would land even better."`;
}

function evaluateCourse(courseId, entry, dish, guest) {
  const c = entry.catch;
  const buff = dishBuffOf(dish.id, c, { potency: 1 });
  const q = clamp(Number(c.q) || 0, 0, 100);
  const rarity = Number(c.rarity) || 0;
  const freshMul = q / 100;
  let fit = 0.92 + freshMul * 0.48 + rarity * 0.06;
  if (guest.school === buff.kind) fit += 0.22;
  if (guest.likes && guest.likes.includes(dish.id)) fit += 0.18;
  if (guest.water === 'salt' && isSaltwater(c)) fit += 0.14;
  if (guest.water === 'fresh' && !isSaltwater(c)) fit += 0.14;
  if (courseId === 'main') fit += Math.min(0.18, (Number(c.weightKg) || 0) * 0.035);
  if (courseId === 'soup') fit += Math.max(0, 0.16 - Math.abs((Number(c.weightKg) || 0) - 1.6) * 0.05);
  const score = +clamp(2.8 + fit * 1.18, 2.8, 5).toFixed(1);
  const freshBonus = +(freshMul * 0.32).toFixed(2);
  const revenue = Math.max(72, Math.round(sellValue(c) * (0.58 + score * 0.22 + freshBonus)));
  const repGain = Math.max(12, Math.round(6 + score * 5 + q / 7 + rarity * 3 + (guest.school === buff.kind ? 3 : 0)));
  const ctx = { entry, dish, guest, buff, score };
  return {
    courseId,
    entry,
    dish,
    guest,
    buff,
    score,
    freshBonus,
    revenue,
    repGain,
    quoteZh: guestQuote(guest, ctx),
    quoteEn: guestQuote(guest, ctx)
  };
}

function serviceNight(st) {
  const entries = allEntries(st);
  sanitizeMenu(st, entries);
  const guests = ensureGuests(st);
  const resolved = COURSE_ORDER.map((courseId) => {
    const picked = getSelection(st, courseId, entries);
    return picked ? { courseId, ...picked } : null;
  });
  if (resolved.some((x) => !x)) {
    return { ok: false, error: tr('三道主厨席单尚未排满。', 'The three-course chef menu is not complete yet.') };
  }

  const before = getLevelInfo(st.reputation || 0);
  const results = resolved.map(({ courseId, entry, dish }) => evaluateCourse(courseId, entry, dish, guests[courseId]));
  const totalCoins = results.reduce((sum, x) => sum + x.revenue, 0);
  const repGain = results.reduce((sum, x) => sum + x.repGain, 0);
  const overall = +(results.reduce((sum, x) => sum + x.score, 0) / results.length).toFixed(1);

  profile.coins += totalCoins;
  st.reputation += repGain;
  st.openCount = (st.openCount || 0) + 1;
  st.starsBest = Math.max(st.starsBest || 0, overall);

  const after = getLevelInfo(st.reputation || 0);
  st.lastResult = {
    at: Date.now(),
    overall,
    totalCoins,
    repGain,
    beforeLevel: before.level,
    afterLevel: after.level,
    afterTitleZh: after.zh,
    afterTitleEn: after.en,
    results
  };
  st.serviceLog = [
    {
      at: st.lastResult.at,
      overall,
      coins: totalCoins,
      repGain,
      titleZh: after.zh,
      titleEn: after.en
    },
    ...(st.serviceLog || [])
  ].slice(0, 8);
  st.night = Math.max(1, (st.night || 1) + 1);
  st.guests = generateGuests(st.night);
  save();

  return { ok: true, result: st.lastResult };
}

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
#ui .modal > .paper.izk-paper {
  width: min(1100px, 96vw) !important;
  max-height: calc(100dvh - 28px);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 18px 18px 18px;
  border-radius: 30px;
  background:
    radial-gradient(circle at 18% 0%, rgba(245, 251, 255, .95), rgba(245, 251, 255, .75) 34%, rgba(235, 244, 251, .82) 62%, rgba(231, 240, 248, .9)),
    linear-gradient(180deg, rgba(255,255,255,.92), rgba(242,247,252,.96));
  box-shadow: 0 30px 90px -24px rgba(20, 42, 64, .34), inset 0 1px 0 rgba(255,255,255,.78);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}
#ui .modal > .paper.izk-paper > .x {
  top: 14px;
  right: 14px;
  width: 34px;
  height: 34px;
  border-radius: 999px;
  background: rgba(235, 242, 248, .9);
  color: #35556f;
  box-shadow: 0 10px 24px -16px rgba(37, 67, 93, .6);
}
.izk-shell {
  display: flex;
  flex-direction: column;
  min-height: 0;
  max-height: calc(100dvh - 64px);
  color: #27445c;
  font: 13px/1.58 system-ui, -apple-system, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif;
}
.izk-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding-right: 4px;
}
.izk-scroll::-webkit-scrollbar {
  width: 10px;
}
.izk-scroll::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(116, 152, 184, .28);
  border: 2px solid rgba(255,255,255,.4);
}
.izk-hero {
  position: relative;
  overflow: hidden;
  padding: 18px 18px 16px;
  border-radius: 24px;
  background:
    linear-gradient(135deg, rgba(245, 251, 255, .94), rgba(226, 238, 248, .88)),
    linear-gradient(180deg, rgba(255,255,255,.7), rgba(255,255,255,.5));
  border: 1px solid rgba(171, 196, 220, .34);
  box-shadow: 0 18px 42px -26px rgba(28, 54, 74, .44), inset 0 1px 0 rgba(255,255,255,.82);
}
.izk-hero::before,
.izk-hero::after {
  content: '';
  position: absolute;
  pointer-events: none;
}
.izk-hero::before {
  inset: auto -10% -38% auto;
  width: 360px;
  height: 220px;
  background: radial-gradient(circle, rgba(222, 191, 131, .18), rgba(222, 191, 131, 0) 68%);
}
.izk-hero::after {
  inset: 12px auto auto 18px;
  width: 140px;
  height: 46px;
  background: linear-gradient(90deg, rgba(118, 157, 191, .18), rgba(118, 157, 191, 0));
  clip-path: polygon(0 60%, 15% 34%, 34% 72%, 56% 24%, 71% 76%, 100% 40%, 100% 100%, 0 100%);
}
.izk-topline,
.izk-subline,
.izk-stats,
.izk-guest-list,
.izk-course-grid,
.izk-section {
  margin-top: 14px;
}
.izk-title {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: 248px minmax(0, 1fr);
  align-items: center;
  gap: 16px;
}
.izk-title-main {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding-right: 112px;
}
.izk-signboard-plaque {
  position: relative;
  width: 248px;
  aspect-ratio: 3 / 2;
  border-radius: 18px;
  overflow: hidden;
  background: radial-gradient(circle at 50% 42%, rgba(56, 36, 22, .32), rgba(20, 34, 48, .08));
  box-shadow: 0 16px 34px -20px rgba(24, 38, 52, .52), inset 0 1px 0 rgba(255,255,255,.72);
}
.izk-signboard-plaque img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  filter: drop-shadow(0 8px 16px rgba(26, 16, 8, .28));
}
.izk-signboard-calligraphy {
  position: absolute;
  left: 52%;
  top: 40%;
  transform: translate(-50%, -50%);
  padding: 2px 10px;
  font: 800 17px/1.15 "Noto Serif SC", "Songti SC", "STSong", Georgia, serif;
  letter-spacing: .16em;
  color: #fff3d1;
  text-shadow: 0 1px 2px rgba(18, 9, 4, .95), 0 0 12px rgba(235, 176, 84, .48);
  white-space: nowrap;
  pointer-events: none;
}
.izk-lantern-cluster {
  position: absolute;
  top: -8px;
  right: 12px;
  width: 124px;
  height: 124px;
  object-fit: contain;
  pointer-events: none;
  z-index: 1;
  filter: drop-shadow(0 10px 22px rgba(232, 134, 46, .34));
  opacity: .96;
}
.izk-buff-emblem {
  width: 20px;
  height: 20px;
  object-fit: contain;
  display: inline-block;
  vertical-align: middle;
  flex: none;
  filter: drop-shadow(0 2px 4px rgba(28, 44, 62, .18));
}
.izk-title h2 {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
  letter-spacing: .01em;
}
.izk-title p {
  margin: 6px 0 0;
  color: #5a768d;
}
.izk-badges,
.izk-actions,
.izk-reward-row,
.izk-option-meta,
.izk-selection-meta,
.izk-result-head,
.izk-result-meta,
.izk-history-row,
.izk-stat-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.izk-pill,
.izk-chip,
.izk-guest-pref,
.izk-src,
.izk-small {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 28px;
  padding: 0 12px;
  border-radius: 999px;
  background: rgba(255,255,255,.62);
  color: #45627a;
  font-weight: 650;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.72);
}
.izk-pill.gold {
  background: rgba(248, 236, 212, .84);
  color: #89602b;
}
.izk-pill.mint {
  background: rgba(223, 244, 235, .86);
  color: #24674f;
}
.izk-pill.sky {
  background: rgba(224, 238, 250, .88);
  color: #2e5e86;
}
.izk-pill.warm {
  background: rgba(248, 230, 219, .84);
  color: #9c5234;
}
.izk-title-note {
  max-width: 430px;
}
.izk-ink {
  color: #5a758c;
  opacity: .88;
}
.izk-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.izk-stat {
  padding: 14px 14px 12px;
  border-radius: 20px;
  background: rgba(255,255,255,.72);
  border: 1px solid rgba(182, 203, 222, .32);
  box-shadow: 0 16px 34px -28px rgba(24, 51, 72, .5);
}
.izk-stat b {
  display: block;
  font-size: 20px;
  color: #27445c;
}
.izk-stat span {
  color: #648099;
}
.izk-progress {
  margin-top: 8px;
  height: 10px;
  border-radius: 999px;
  background: rgba(189, 209, 224, .42);
  overflow: hidden;
}
.izk-progress > i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, rgba(111, 178, 221, .9), rgba(220, 183, 109, .9));
}
.izk-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}
.izk-section-title h3 {
  margin: 0;
  font-size: 16px;
}
.izk-note {
  color: #648099;
}
.izk-guest-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.izk-guest {
  padding: 14px;
  border-radius: 20px;
  background: rgba(255,255,255,.7);
  border: 1px solid rgba(182, 203, 222, .34);
  box-shadow: 0 16px 34px -28px rgba(25, 50, 70, .5);
}
.izk-guest b {
  font-size: 14px;
}
.izk-guest p {
  margin: 7px 0 0;
  color: #5f7c95;
}
.izk-reward-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.izk-reward {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: 20px;
  background: rgba(255,255,255,.72);
  border: 1px solid rgba(182, 203, 222, .34);
}
.izk-course-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.izk-course {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
  padding: 14px;
  border-radius: 22px;
  background: rgba(255,255,255,.68);
  border: 1px solid rgba(182, 203, 222, .34);
  box-shadow: 0 16px 34px -28px rgba(24, 51, 72, .5);
}
.izk-course h4 {
  margin: 0;
  font-size: 15px;
}
.izk-selection,
.izk-option {
  position: relative;
  overflow: hidden;
  padding: 11px;
  border-radius: 18px;
  background: rgba(244, 249, 253, .95);
  border: 1px solid rgba(190, 210, 225, .42);
  transition: transform .22s cubic-bezier(.34, 1.56, .64, 1), box-shadow .22s, border-color .2s, background .2s;
}
.izk-option {
  cursor: pointer;
}
.izk-option:hover {
  transform: translateY(-2px) scale(1.012);
  box-shadow: 0 16px 32px -24px rgba(27, 55, 79, .58);
}
.izk-option.on,
.izk-selection.on {
  border-color: rgba(90, 150, 203, .65);
  box-shadow: 0 20px 34px -24px rgba(45, 93, 132, .52);
  background: linear-gradient(180deg, rgba(250,254,255,.96), rgba(234,244,251,.98));
}
.izk-card-art {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 1.56 / 1;
  border-radius: 14px;
  overflow: hidden;
  background: linear-gradient(135deg, rgba(231, 240, 248, .96), rgba(248, 251, 254, .96));
}
.izk-card-art img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.izk-card-fallback {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  color: #587691;
  font-size: 22px;
  font-weight: 700;
}
.izk-selection h5,
.izk-option h5 {
  margin: 10px 0 5px;
  font-size: 14px;
}
.izk-selection p,
.izk-option p,
.izk-empty p {
  margin: 0;
  color: #607d95;
}
.izk-empty {
  padding: 15px 14px;
  border-radius: 18px;
  background: rgba(240, 246, 251, .88);
  border: 1px dashed rgba(160, 188, 210, .65);
}
.izk-options {
  display: grid;
  gap: 8px;
}
.izk-score {
  position: relative;
  height: 14px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(203, 216, 229, .44);
}
.izk-score > i,
.izk-score > b {
  position: absolute;
  inset: 0;
}
.izk-score > b {
  background: linear-gradient(90deg, rgba(247, 211, 128, .95), rgba(243, 181, 84, .95));
}
.izk-score > i {
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,.34) 0 18%, rgba(255,255,255,0) 18% 20%);
}
.izk-results {
  padding: 14px;
  border-radius: 22px;
  background: rgba(255,255,255,.72);
  border: 1px solid rgba(182, 203, 222, .34);
}
.izk-result-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 10px;
}
.izk-result {
  padding: 13px;
  border-radius: 18px;
  background: rgba(243, 248, 252, .96);
  border: 1px solid rgba(194, 212, 226, .42);
}
.izk-result p {
  margin: 9px 0 0;
  color: #58748b;
}
.izk-history {
  display: grid;
  gap: 8px;
}
.izk-history-row {
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-radius: 16px;
  background: rgba(247, 251, 254, .86);
  border: 1px solid rgba(196, 214, 228, .36);
}
.izk-footer {
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 14px;
  padding: 12px 0 calc(2px + env(safe-area-inset-bottom, 0px));
  background: linear-gradient(180deg, rgba(242,247,252,0), rgba(242,247,252,.82) 22%, rgba(242,247,252,.96));
}
.izk-btnrow {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.izk-btn {
  min-height: 40px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  cursor: pointer;
  font: 700 13px/1 inherit;
  color: #2f516a;
  background: rgba(231, 240, 248, .98);
  box-shadow: 0 18px 36px -24px rgba(27, 55, 79, .48), inset 0 1px 0 rgba(255,255,255,.75);
  transition: transform .2s cubic-bezier(.34, 1.56, .64, 1), background .2s, box-shadow .2s;
}
.izk-btn:hover {
  transform: translateY(-1px) scale(1.02);
}
.izk-btn:active {
  transform: scale(.96);
}
.izk-btn.primary {
  color: #7a4d16;
  background: linear-gradient(180deg, rgba(252, 239, 213, .98), rgba(246, 221, 175, .98));
}
.izk-btn.mint {
  color: #1f6850;
  background: linear-gradient(180deg, rgba(231, 248, 240, .98), rgba(208, 239, 224, .98));
}
.izk-btn.ghost {
  color: #59758e;
  background: rgba(244, 249, 253, .92);
}
.izk-btn[disabled] {
  opacity: .55;
  cursor: not-allowed;
  transform: none !important;
}
.izk-kicker {
  color: #7390a9;
  font-weight: 700;
  letter-spacing: .05em;
  text-transform: uppercase;
}
@media (max-width: 980px) {
  .izk-stats,
  .izk-guest-list,
  .izk-reward-row,
  .izk-course-grid,
  .izk-result-list {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .izk-course-grid .izk-course:last-child {
    grid-column: 1 / -1;
  }
}
@media (max-width: 740px) {
  #ui .modal > .paper.izk-paper {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    width: 100vw !important;
    max-height: min(92dvh, 820px);
    border-radius: 28px 28px 0 0;
    padding: 14px 14px calc(10px + env(safe-area-inset-bottom, 0px));
    margin: 0;
  }
  .izk-shell {
    min-height: 0;
    max-height: calc(92dvh - 32px);
  }
  .izk-scroll {
    padding-bottom: 122px;
  }
  .izk-stats,
  .izk-guest-list,
  .izk-reward-row,
  .izk-course-grid,
  .izk-result-list {
    grid-template-columns: 1fr;
  }
  .izk-title {
    grid-template-columns: 1fr;
  }
  .izk-title-main {
    padding-right: 0;
  }
  .izk-signboard-plaque {
    width: min(240px, 74vw);
  }
  .izk-lantern-cluster {
    width: 88px;
    height: 88px;
    top: -4px;
    right: 6px;
    opacity: .88;
  }
  .izk-footer {
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: calc(10px + env(safe-area-inset-bottom, 0px));
    padding: 10px;
    border-radius: 22px;
    background: rgba(245, 250, 254, .96);
    box-shadow: 0 22px 40px -26px rgba(28, 55, 77, .48);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    flex-direction: column;
    align-items: stretch;
  }
  .izk-btnrow {
    width: 100%;
  }
  .izk-btn {
    flex: 1 1 0;
    justify-content: center;
  }
}
@media (prefers-reduced-motion: reduce) {
  .izk-btn,
  .izk-option,
  .izk-selection {
    transition: none !important;
  }
}
`;
  document.head.append(st);
}

function scoreBar(score) {
  const pct = clamp((Number(score) || 0) / 5, 0, 1) * 100;
  return h('div', { class: 'izk-score', 'aria-hidden': 'true' },
    h('b', { style: { clipPath: `inset(0 ${100 - pct}% 0 0 round 999px)` } }),
    h('i'));
}

function buffEmblemNode(buffKind, fallbackIcon = '✨', size = 20) {
  const src = buffEmblemUrl(buffKind);
  if (!src) return fallbackIcon;
  const wrap = h('span', { style: { display: 'inline-flex', alignItems: 'center' } },
    h('img', {
      class: 'izk-buff-emblem',
      src,
      alt: '',
      loading: 'lazy',
      style: { width: `${size}px`, height: `${size}px` },
      onerror: (e) => {
        const p = e.currentTarget.parentNode;
        if (p) p.textContent = fallbackIcon || '✨';
      }
    })
  );
  return wrap;
}

function dishArt(dishId) {
  const src = dishCardUrl(dishId);
  return h('span', { class: 'izk-card-art' },
    src
      ? h('img', { src, alt: '', loading: 'lazy', onerror: (e) => { e.currentTarget.remove(); } })
      : null,
    h('span', { class: 'izk-card-fallback' }, '🏮'));
}

function selectionCard(sel) {
  const c = sel.entry.catch;
  const dish = sel.dish;
  const buff = dishBuffOf(dish.id, c, { potency: 1 });
  return h('div', { class: 'izk-selection on' },
    dishArt(dish.id),
    h('h5', {}, dishLabel(dish, c)),
    h('div', { class: 'izk-selection-meta' },
      h('span', { class: 'izk-src' }, sel.entry.label),
      h('span', { class: 'izk-chip' }, `${fishName(c)} · Fida ${c.q}`),
      h('span', { class: 'izk-chip' }, `${c.weightKg} kg`),
      h('span', { class: 'izk-chip' },
        buffEmblemNode(buff.kind, buff.icon, 20),
        zhNow() ? buff.titleZh : buff.titleEn)),
    h('p', {}, zhNow() ? buff.flavorZh : buff.flavorEn));
}

function choiceCard(st, courseId, opt, repaint) {
  const current = st.menu[courseId];
  const active = !!(current && current.entryKey === opt.entry.key && current.dishId === opt.dish.id);
  const c = opt.entry.catch;
  const buff = dishBuffOf(opt.dish.id, c, { potency: 1 });
  return h('div', {
    class: `izk-option${active ? ' on' : ''}`,
    onclick: () => {
      initAudio();
      sfx.click && sfx.click();
      st.menu[courseId] = { entryKey: opt.entry.key, dishId: opt.dish.id };
      save();
      repaint();
    }
  },
  dishArt(opt.dish.id),
  h('h5', {}, dishLabel(opt.dish, c)),
  h('div', { class: 'izk-option-meta' },
    h('span', { class: 'izk-src' }, opt.entry.label),
    h('span', { class: 'izk-chip' }, `${fishName(c)} · Fida ${c.q}`),
    h('span', { class: 'izk-chip' }, `${c.weightKg} kg`),
    h('span', { class: 'izk-chip' },
      buffEmblemNode(buff.kind, buff.icon, 18),
      zhNow() ? buff.titleZh : buff.titleEn)),
  h('p', {}, zhNow() ? buff.descZh : buff.descEn));
}

function renderCourse(st, courseId, repaint) {
  const meta = COURSE_META[courseId];
  const entries = allEntries(st);
  const picked = getSelection(st, courseId, entries);
  const opts = courseOptions(st, courseId);
  return h('div', { class: 'izk-course' },
    h('div', { class: 'izk-section-title' },
      h('h4', {}, `${meta.icon} ${zhNow() ? meta.zh : meta.en}`),
      picked && h('button', {
        class: 'izk-btn ghost',
        type: 'button',
        onclick: (e) => {
          e.stopPropagation();
          initAudio();
          sfx.click && sfx.click();
          st.menu[courseId] = null;
          save();
          repaint();
        }
      }, tr('留空重选', 'Clear'))),
    picked
      ? selectionCard(picked)
      : h('div', { class: 'izk-empty' },
        h('p', {}, tr(`今夜的${meta.zh}还未定席。`, `${meta.en} is not set yet.`)),
        h('p', { class: 'izk-note', style: { marginTop: '6px' } },
          tr('受保护巨缸珍鱼会自动跳过，不会误卖宝贝鱼。', 'Protected indoor tank fish are always skipped.'))),
    h('div', { class: 'izk-options' },
      opts.length
        ? opts.map((opt) => choiceCard(st, courseId, opt, repaint))
        : h('div', { class: 'izk-empty' },
          h('p', {}, tr('当前没有适合这道席位的留养鲜货。', 'No suitable ingredient is ready for this course right now.')),
          h('p', { class: 'izk-note', style: { marginTop: '6px' } },
            tr('点下方「领开业赠鲜」即可补齐试营业食材。', 'Use "Opening Gift" below to top up a trial menu.')))));
}

function renderResults(st) {
  const last = st.lastResult;
  if (!last || !Array.isArray(last.results) || !last.results.length) {
    return h('div', { class: 'izk-results' },
      h('div', { class: 'izk-section-title' },
        h('h3', {}, tr('开席回响', 'Service Notes')),
        h('span', { class: 'izk-note' }, tr('尚未试营业', 'No service yet'))),
      h('p', { class: 'izk-note' },
        tr('排好三味主厨席单后，点亮庭院灯笼，三位食客会逐道品鉴并结算今夜营收。', 'Set the three-course menu, light the lantern, and three guests will score the night one course at a time.')));
  }

  const levelUp = last.afterLevel > last.beforeLevel;
  return h('div', { class: 'izk-results' },
    h('div', { class: 'izk-section-title' },
      h('h3', {}, tr('昨夜席评', 'Latest Service')),
      h('span', { class: `izk-pill ${levelUp ? 'gold' : 'sky'}` },
        levelUp ? tr('口碑升阶', 'Reputation Up') : tr('平稳收席', 'Solid Service'))),
    h('div', { class: 'izk-result-head' },
      h('span', { class: 'izk-pill gold' }, `★ ${last.overall.toFixed(1)}`),
      h('span', { class: 'izk-pill mint' }, `+${fmt(last.totalCoins)} ${tr('金币', 'coins')}`),
      h('span', { class: 'izk-pill sky' }, `+${last.repGain} ${tr('口碑', 'rep')}`),
      h('span', { class: 'izk-pill warm' }, zhNow() ? last.afterTitleZh : last.afterTitleEn)),
    h('div', { class: 'izk-result-list' }, last.results.map((row) => {
      const scorePct = Math.round(row.freshBonus * 100);
      return h('div', { class: 'izk-result' },
        h('div', { class: 'izk-result-meta' },
          h('span', { class: 'izk-small' }, `${COURSE_META[row.courseId].icon} ${zhNow() ? COURSE_META[row.courseId].zh : COURSE_META[row.courseId].en}`),
          h('span', { class: 'izk-small' }, `${row.guest.nameZh || row.guest.nameEn} · ${zhNow() ? row.guest.prefZh : row.guest.prefEn}`)),
        h('h5', { style: { margin: '8px 0 6px', fontSize: '14px' } }, dishLabel(row.dish, row.entry.catch)),
        scoreBar(row.score),
        h('div', { class: 'izk-result-meta', style: { marginTop: '8px' } },
          h('span', { class: 'izk-chip' }, `Fida +${scorePct}%`),
          h('span', { class: 'izk-chip' }, `+${fmt(row.revenue)} ${tr('金币', 'coins')}`),
          h('span', { class: 'izk-chip' },
            buffEmblemNode(row.buff.kind, row.buff.icon, 18),
            zhNow() ? row.buff.titleZh : row.buff.titleEn)),
        h('p', {}, zhNow() ? row.quoteZh : row.quoteEn));
    })));
}

function renderHistory(st) {
  if (!st.serviceLog || !st.serviceLog.length) return null;
  return h('div', { class: 'izk-section' },
    h('div', { class: 'izk-section-title' },
      h('h3', {}, tr('近席簿记', 'Recent Nights')),
      h('span', { class: 'izk-note' }, tr('仅保留 8 夜', 'Latest 8 only'))),
    h('div', { class: 'izk-history' }, st.serviceLog.map((row) => h('div', { class: 'izk-history-row' },
      h('span', {}, new Date(row.at).toLocaleString(zhNow() ? 'zh-CN' : 'en-US', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })),
      h('span', { class: 'izk-chip' }, `★ ${row.overall.toFixed(1)}`),
      h('span', { class: 'izk-chip' }, `+${fmt(row.coins)} ${tr('金币', 'coins')}`),
      h('span', { class: 'izk-chip' }, zhNow() ? row.titleZh : row.titleEn)))));
}

export function createIzakaya(ui) {
  injectStyles();

  function repaintFactory(host, close) {
    return function repaint() {
      const st = ensureState();
      const entries = allEntries(st);
      sanitizeMenu(st, entries);
      const level = getLevelInfo(st.reputation || 0);
      const guests = ensureGuests(st);
      const pondN = pondEntries().length;
      const giftN = giftEntries(st).length;
      const rewards = pendingRewards(st);
      const menuReady = COURSE_ORDER.every((courseId) => getSelection(st, courseId, entries));

      const heroSection = h('div', { class: 'izk-hero' },
        NIGHT_BISTRO_LANTERNS_URL && h('img', {
          class: 'izk-lantern-cluster',
          src: NIGHT_BISTRO_LANTERNS_URL,
          alt: '',
          loading: 'eager',
          onerror: (e) => { e.currentTarget.remove(); }
        }),
        h('div', { class: 'izk-kicker' }, tr('courtyard izakaya / fish bistro', 'courtyard izakaya / fish bistro')),
        h('div', { class: 'izk-title' },
          h('div', { class: 'izk-signboard-plaque' },
            NIGHT_BISTRO_SIGNBOARD_URL && h('img', {
              src: NIGHT_BISTRO_SIGNBOARD_URL,
              alt: tr('深夜渔庄木匾招牌', 'Night Bistro Signboard'),
              loading: 'eager',
              onerror: (e) => { e.currentTarget.remove(); }
            }),
            h('span', { class: 'izk-signboard-calligraphy' }, tr('深夜渔庄', 'NIGHT BISTRO'))
          ),
          h('div', { class: 'izk-title-main' },
            h('div', { class: 'izk-title-note' },
              h('h2', {}, tr('🏮 江南庭院深夜渔庄', '🏮 Jiangnan Courtyard Night Fish Bistro')),
              h('p', {}, tr('白日蓄鱼，入夜开席。仅从露天私家鱼塘借鲜点席，受保护巨缸珍鱼自动跳过，绝不误卖。', 'Stock fish by day, open lanterns by night. Only outdoor pond fish are borrowed for service, and protected indoor trophies are skipped automatically.'))),
            h('div', { class: 'izk-badges' },
              h('span', { class: 'izk-pill gold' },
                buffEmblemNode('night_feast', '🏮', 18),
                `★ ${level.level} · ${zhNow() ? level.zh : level.en}`),
              h('span', { class: 'izk-pill sky' }, `+${st.reputation} ${tr('口碑', 'rep')}`),
              rewards.length ? h('span', { class: 'izk-pill mint' }, `${rewards.length} ${tr('项可领奖', 'reward(s) ready')}`) : null,
              st.badgeTitle ? h('span', { class: 'izk-pill warm' }, st.badgeTitle) : null))),
        h('div', { class: 'izk-subline izk-note' },
          tr('清透果冻卡片与水墨留白只做 DOM 呈现，零额外 WebGL 开销。', 'Jelly-clear cards and ink-wash whitespace are rendered in pure DOM with zero extra WebGL cost.')),
        h('div', { class: 'izk-stats' },
          h('div', { class: 'izk-stat' }, h('b', {}, pondN), h('span', {}, tr('尾可借鲜私塘鱼', 'pond fish ready'))),
          h('div', { class: 'izk-stat' }, h('b', {}, giftN), h('span', {}, tr('份开业赠鲜食材', 'trial gift ingredients'))),
          h('div', { class: 'izk-stat' }, h('b', {}, `★ ${(st.starsBest || 0).toFixed(1)}`), h('span', {}, tr('历史最高席评', 'best service'))),
          h('div', { class: 'izk-stat' },
            h('b', {}, level.next ? `${Math.max(0, level.next.need - (st.reputation || 0))}` : tr('已满星', 'Maxed')),
            h('span', {}, level.next ? tr(`距 ${level.next.zh}`, `to ${level.next.en}`) : tr('五星已定', 'Top tier reached')),
            h('div', { class: 'izk-progress' }, h('i', { style: { width: `${Math.round(level.progress * 100)}%` } })))));

      const guestSection = h('div', { class: 'izk-section' },
        h('div', { class: 'izk-section-title' },
          h('h3', {}, tr('今夜食客', 'Tonight\'s Guests')),
          h('span', { class: 'izk-note' }, tr('三位客人各自盯一味', 'Each guest focuses on one course'))),
        h('div', { class: 'izk-guest-list' }, COURSE_ORDER.map((courseId) => {
          const g = guests[courseId];
          return h('div', { class: 'izk-guest' },
            h('b', {}, `${COURSE_META[courseId].icon} ${g.nameZh || g.nameEn}`),
            h('div', { style: { marginTop: '8px' } },
              h('span', { class: 'izk-guest-pref' },
                buffEmblemNode(g.school, '✨', 17),
                zhNow() ? g.prefZh : g.prefEn)),
            h('p', {}, zhNow() ? g.finishZh : g.finishEn));
        })));

      const rewardSection = rewards.length ? h('div', { class: 'izk-section' },
        h('div', { class: 'izk-section-title' },
          h('h3', {}, tr('掌柜回礼', 'Steward Rewards')),
          h('span', { class: 'izk-note' }, tr('轻量收藏向，不伤平衡', 'Lightweight and balance-safe'))),
        h('div', { class: 'izk-reward-row' }, rewards.map((rw) => h('div', { class: 'izk-reward' },
          h('div', { class: 'izk-stat-row' },
            h('span', { class: 'izk-pill gold' }, `${rw.icon} Lv.${rw.level}`),
            h('b', { style: { fontSize: '15px' } }, zhNow() ? rw.zh : rw.en)),
          h('p', { class: 'izk-note' }, zhNow() ? rw.noteZh : rw.noteEn),
          h('button', {
            class: 'izk-btn mint',
            type: 'button',
            onclick: () => {
              initAudio();
              sfx.coin && sfx.coin();
              const msg = rewardClaim(st, rw.id);
              if (msg && ui.toast) ui.toast(msg);
              ui.renderRail && ui.renderRail();
              repaint();
            }
          }, tr('立即领取', 'Claim now'))
        )))) : null;

      const menuSection = h('div', { class: 'izk-section' },
        h('div', { class: 'izk-section-title' },
          h('h3', {}, tr('三味主厨席单', 'Three-Course Chef Menu')),
          h('span', { class: 'izk-note' }, tr('可一键试营业配席，也可逐道自选。', 'Auto-curate a trial menu, or choose each course manually.'))),
        h('div', { class: 'izk-course-grid' }, COURSE_ORDER.map((courseId) => renderCourse(st, courseId, repaint))));

      const footer = h('div', { class: 'izk-footer' },
        h('div', { class: 'izk-btnrow' },
          h('button', {
            class: 'izk-btn ghost',
            type: 'button',
            onclick: () => {
              initAudio();
              sfx.click && sfx.click();
              seedTrialStock(st);
              autoCurate(st, { seedIfNeeded: true, overwrite: false });
              if (ui.toast) ui.toast(tr('已备好开业赠鲜与试营业席单。', 'Opening gift ingredients and a trial menu are ready.'));
              repaint();
            }
          }, tr('🎁 领开业赠鲜', '🎁 Opening Gift')),
          h('button', {
            class: 'izk-btn mint',
            type: 'button',
            onclick: () => {
              initAudio();
              sfx.click && sfx.click();
              autoCurate(st, { seedIfNeeded: true, overwrite: true });
              if (ui.toast) ui.toast(tr('已按鲜度与席位自动排好三道主厨席单。', 'The chef menu has been auto-curated by freshness and course fit.'));
              repaint();
            }
          }, tr('🪄 一键试营业配席', '🪄 Auto Curate')),
          h('button', { class: 'izk-btn ghost', type: 'button', onclick: close }, tr('先收灯笼', 'Close'))),
        h('div', { class: 'izk-btnrow' },
          h('button', {
            class: 'izk-btn primary',
            type: 'button',
            disabled: !menuReady,
            onclick: () => {
              initAudio();
              sfx.coin && sfx.coin();
              const res = serviceNight(st);
              if (!res.ok) {
                ui.toast && ui.toast(res.error, { tone: 'bad' });
                repaint();
                return;
              }
              const msg = res.result.afterLevel > res.result.beforeLevel
                ? tr(
                  `🏮 今夜营收 +${fmt(res.result.totalCoins)}，口碑晋升【${res.result.afterTitleZh}】！`,
                  `🏮 +${fmt(res.result.totalCoins)} coins tonight, promoted to ${res.result.afterTitleEn}!`
                )
                : tr(
                  `🏮 今夜营收 +${fmt(res.result.totalCoins)}，席评 ★${res.result.overall.toFixed(1)}。`,
                  `🏮 +${fmt(res.result.totalCoins)} coins tonight, service rated ★${res.result.overall.toFixed(1)}.`
                );
              ui.toast && ui.toast(msg);
              ui.renderRail && ui.renderRail();
              repaint();
            }
          }, tr('🏮 点亮庭院灯笼 · 开席迎客', '🏮 Light Lanterns · Open Service'))));

      host.innerHTML = '';
      host.append(
        h('div', { class: 'izk-scroll' }, heroSection, guestSection, rewardSection, menuSection, renderResults(st), renderHistory(st)),
        footer
      );
    };
  }

  function open({ trial = false } = {}) {
    const st = ensureState();
    ensureGuests(st);
    if (trial) {
      seedTrialStock(st);
      autoCurate(st, { seedIfNeeded: true, overwrite: false });
    }
    ui.modal((paper, close) => {
      paper.classList.add('izk-paper');
      const host = h('div', { class: 'izk-shell' });
      paper.append(host);
      repaintFactory(host, close)();
    }, { wide: true });
  }

  return {
    open,
    openTrial: () => open({ trial: true }),
    pendingRewards: () => pendingRewards(ensureState()).length
  };
}
