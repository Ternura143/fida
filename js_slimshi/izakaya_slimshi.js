/* Courtyard Izakaya / Fish Bistro 3-Table Pairing Game (izakaya_slimshi.js).
   Light-pastel × Jiangnan night banquet aesthetic. Pure DOM + SVG/PNG overlay only:
   zero extra WebGL work, zero scene mutation, and outdoor pond fish are borrowed without consumption. */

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
import { showCuteSceneLoader, dismissAllSceneLoaders } from './fishloader_slimshi.js';

const STYLE_ID = 'fida-izakaya-slimshi-style';
const COURSE_ORDER = ['appetizer', 'main', 'soup'];

const COURSE_META = {
  appetizer: {
    icon: '🥢',
    seatZh: '一号雅座 · 前菜',
    seatEn: 'Table 1 · Appetizer',
    zh: '前菜',
    en: 'Appetizer',
    dishIds: ['cishen', 'qingzheng', 'shanbei']
  },
  main: {
    icon: '🔥',
    seatZh: '二号雅座 · 主菜',
    seatEn: 'Table 2 · Main Course',
    zh: '主菜',
    en: 'Main',
    dishIds: ['hongshao', 'songshu', 'suancai', 'xiangjian', 'kaoyu', 'youmen']
  },
  soup: {
    icon: '🍲',
    seatZh: '三号雅座 · 汤品',
    seatEn: 'Table 3 · Soup',
    zh: '汤品',
    en: 'Soup',
    dishIds: ['yutang']
  }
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
    zh: '秘制大师窝料 ×4',
    en: 'Master Chum Basket ×4',
    noteZh: '升至二星掌柜赠礼，打窝聚鱼更稳。',
    noteEn: 'Unlocked at 2-Star Bistro; practical groundbait gift.'
  },
  {
    id: 'liveBaitBox',
    level: 4,
    icon: '🪣',
    zh: '稀有鲜活饵鱼礼盒',
    en: 'Rare Live-Bait Gift Box',
    noteZh: '升至四星赠礼，竹荚鱼与鲭鱼直送增氧饵桶。',
    noteEn: 'Unlocked at 4-Star Bistro; saltwater live bait sent to your bucket.'
  },
  {
    id: 'shopkeeperBadge',
    level: 5,
    icon: '🎖️',
    zh: '渔庄掌灯掌柜徽记',
    en: 'Lantern Steward Crest',
    noteZh: '五星名庄雅致收藏头衔，铭刻江南第一鲜庄荣光。',
    noteEn: 'Unlocked at 5-Star Bistro; prestigious cosmetic steward title.'
  }
];

const GUEST_POOLS = {
  appetizer: [
    {
      id: 'su-elder',
      avatar: '👴',
      nameZh: '苏老先生',
      nameEn: 'Elder Su',
      prefZh: '喜清淡本味河鲜',
      prefEn: 'Prefers delicate freshwater sweetness',
      school: 'calm',
      water: 'fresh',
      likes: ['qingzheng', 'cishen'],
      finishZh: '轻轻一蒸一切，才见江南水气',
      finishEn: 'Light hands reveal the river at its finest'
    },
    {
      id: 'gu-seamstress',
      avatar: '🧵',
      nameZh: '顾娘子',
      nameEn: 'Madam Gu',
      prefZh: '爱海味清雅与刀工留白',
      prefEn: 'Loves ocean delicacy and clean knife work',
      school: 'luck',
      water: 'salt',
      likes: ['cishen', 'shanbei'],
      finishZh: '刀口齐，海风鲜甜也静下来',
      finishEn: 'Precise cuts settle the mind as well'
    },
    {
      id: 'ajiu-storyteller',
      avatar: '🪕',
      nameZh: '评弹阿九',
      nameEn: 'Ajiu the Balladeer',
      prefZh: '偏爱河岸小碟与鲜口起调',
      prefEn: 'Enjoys bright river starters that open the night',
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
      avatar: '🧭',
      nameZh: '海商林掌柜',
      nameEn: 'Merchant Lin',
      prefZh: '慕远海浓香重肴与香煎排面',
      prefEn: 'Seeks bold sea flavors and pan-seared elegance',
      school: 'bounty',
      water: 'salt',
      likes: ['youmen', 'xiangjian', 'kaoyu'],
      finishZh: '酱香和海风一齐压上来，才算过瘾',
      finishEn: 'It needs sauce and sea wind together to satisfy'
    },
    {
      id: 'yan-boatman',
      avatar: '🛶',
      nameZh: '严伯',
      nameEn: 'Old Yan',
      prefZh: '好炭火酱香、酸汤与夜酒河鲜',
      prefEn: 'Loves charcoal, red braise, and tangy river broth',
      school: 'power',
      water: 'fresh',
      likes: ['hongshao', 'suancai', 'kaoyu'],
      finishZh: '夜里就该有这股火气，才镇得住酒',
      finishEn: 'A night dish needs this heat to stand with the wine'
    },
    {
      id: 'shen-younglord',
      avatar: '🪭',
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
      avatar: '📜',
      nameZh: '夜归书生',
      nameEn: 'Late Scholar',
      prefZh: '求一碗暖胃浓白河鱼汤',
      prefEn: 'Just wants a warming milky river broth',
      school: 'calm',
      water: 'fresh',
      likes: ['yutang'],
      finishZh: '汤白而不腻，正好暖醒今夜倦意',
      finishEn: 'Milky yet clean: exactly what the road home needed'
    },
    {
      id: 'xu-apothecary',
      avatar: '🌿',
      nameZh: '许药师',
      nameEn: 'Apothecary Xu',
      prefZh: '重河鲜润口回甘与热汤气',
      prefEn: 'Values gentle aroma and a long fresh finish',
      school: 'calm',
      water: 'fresh',
      likes: ['yutang'],
      finishZh: '这汤气一提，整个人都缓了下来',
      finishEn: 'The steam alone eases the body before the sip lands'
    },
    {
      id: 'old-watchman',
      avatar: '🏮',
      nameZh: '更夫老周',
      nameEn: 'Watchman Zhou',
      prefZh: '夜巡后只认一口滚热鲜鱼汤',
      prefEn: 'After a night round, only hot fish soup matters',
      school: 'calm',
      water: 'fresh',
      likes: ['yutang'],
      finishZh: '巡街一夜回来，就盼这一碗',
      finishEn: 'After a whole night on watch, this is the bowl you hope for'
    }
  ]
};

const TRIAL_STOCK = [
  { id: 'mandarin', q: 94 },
  { id: 'seabream', q: 92 },
  { id: 'bass', q: 90 },
  { id: 'prawn', q: 89 },
  { id: 'scallop', q: 88 },
  { id: 'crucian', q: 88 }
];

const SHORT_DISH_ZH = {
  qingzheng: '清蒸鱼',
  cishen: '刺身',
  shanbei: '蒜蓉蒸扇贝',
  hongshao: '红烧鱼',
  songshu: '松鼠鱼',
  suancai: '酸菜鱼',
  xiangjian: '香煎鱼排',
  kaoyu: '万州烤鱼',
  youmen: '油焖大虾',
  yutang: '豆腐鱼汤'
};

const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) {
    if (kid != null && kid !== false) {
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
  }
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
  if (!sp) return false;
  if (sp.seafood) return true;
  return !!(sp.where && (sp.where.coast || sp.where.harbor));
}

function waterBadgeText(c) {
  return isSaltwater(c) ? tr('🌊 海鲜', '🌊 Sea') : tr('🌿 河鲜', '🌿 River');
}

function guestCravingDishesText(guest) {
  const likes = Array.isArray(guest && guest.likes) ? guest.likes : [];
  if (!likes.length) return '';
  return likes
    .map((id) => {
      if (zhNow() && SHORT_DISH_ZH[id]) return SHORT_DISH_ZH[id];
      const d = DISH[id];
      return d ? (zhNow() ? d.zh : d.en) : id;
    })
    .join(' / ');
}

function defaultState() {
  return {
    v: 2,
    reputation: 0,
    openCount: 0,
    night: 1,
    starsBest: 0,
    badgeTitle: '',
    tutorialSeen: false,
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
    tutorialSeen: !!cur.tutorialSeen,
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
  const valid = st.guests && COURSE_ORDER.every((course) => {
    const g = st.guests[course];
    return g && g.id && Array.isArray(g.likes);
  });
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
      label: tr('露天私塘', 'Outdoor Pond'),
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
      label: tr('鲜鱼篮', 'Starter Basket'),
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

function dishLabel(dish, c) {
  const sp = SPECIES[c && c.id];
  return dishName(dish, c, zhNow() ? 'zh' : 'en', sp ? sp.zh : '', sp ? sp.en : '', c && c.look);
}

function guestQuote(guest, ctx) {
  const dish = dishLabel(ctx.dish, ctx.entry.catch);
  const fish = fishName(ctx.entry.catch);
  if (zhNow()) {
    if (ctx.matchTier === 'perfect' || ctx.score >= 4.7) {
      return `“${dish}正中老夫心坎！${fish}鲜气十足，${guest.finishZh}。”`;
    }
    if (ctx.matchTier === 'good' || ctx.score >= 4.1) {
      return `“${dish}颇合今夜胃口，看得出掌柜挑鱼有用心。”`;
    }
    return `“${dish}火候尚稳，若下次换上我偏爱的鱼鲜做法就更妙了。”`;
  }
  if (ctx.matchTier === 'perfect' || ctx.score >= 4.7) {
    return `"${dish} hits the exact craving! ${fish} shines — ${guest.finishEn}."`;
  }
  if (ctx.matchTier === 'good' || ctx.score >= 4.1) {
    return `"${dish} suits the night nicely. Thoughtful fish selection."`;
  }
  return `"${dish} is comforting, though matching my river/sea craving next time would make it sing."`;
}

/* Unified evaluation used BOTH for live match preview pills AND actual night service settlement! */
function evaluateCourse(courseId, entry, dish, guest) {
  const c = entry.catch;
  const buff = dishBuffOf(dish.id, c, { potency: 1 });
  const q = clamp(Number(c.q) || 0, 0, 100);
  const rarity = Number(c.rarity) || 0;
  const freshMul = q / 100;
  const salt = isSaltwater(c);
  const dishMatch = !!(guest && Array.isArray(guest.likes) && guest.likes.includes(dish.id));
  const waterMatch = !!(guest && ((guest.water === 'salt' && salt) || (guest.water === 'fresh' && !salt)));
  const schoolMatch = !!(guest && guest.school === buff.kind);

  let matchTier = 'plain';
  if (dishMatch && waterMatch) matchTier = 'perfect';
  else if (dishMatch || waterMatch) matchTier = 'good';

  let rawScore = 3.25 + freshMul * 0.45 + rarity * 0.04 + (schoolMatch ? 0.10 : 0);
  if (matchTier === 'perfect') rawScore = 4.62 + freshMul * 0.36 + rarity * 0.03 + (schoolMatch ? 0.06 : 0);
  else if (matchTier === 'good') rawScore = 3.92 + freshMul * 0.42 + rarity * 0.04 + (dishMatch ? 0.12 : 0.04);

  if (courseId === 'main') rawScore += Math.min(0.08, (Number(c.weightKg) || 0) * 0.015);
  const score = +clamp(rawScore, 3.2, 5.0).toFixed(1);

  const matchBonusMul = matchTier === 'perfect' ? 1.95 : matchTier === 'good' ? 1.32 : 0.95;
  const baseVal = Math.max(160, sellValue(c) || 220);
  const revenue = Math.max(120, Math.round(baseVal * (0.48 + freshMul * 0.34) * matchBonusMul));
  const repGain = Math.max(
    12,
    Math.round(8 + score * 4.5 + q / 9 + rarity * 2 + (matchTier === 'perfect' ? 10 : matchTier === 'good' ? 4 : 0))
  );

  const pillZh = matchTier === 'perfect'
    ? '🎯 绝配正中下怀 · 预估 ★★★★★'
    : matchTier === 'good'
      ? '👍 合口味 · 预估 ★★★★'
      : '🙂 家常出品 · 预估 ★★★☆';
  const pillEn = matchTier === 'perfect'
    ? '🎯 Perfect Match · Est. ★★★★★'
    : matchTier === 'good'
      ? '👍 Good Fit · Est. ★★★★'
      : '🙂 Home Style · Est. ★★★☆';

  const ctx = { entry, dish, guest, buff, score, matchTier };
  return {
    courseId,
    entry,
    dish,
    guest,
    buff,
    score,
    dishMatch,
    waterMatch,
    matchTier,
    pillZh,
    pillEn,
    freshBonus: +(freshMul * 0.34).toFixed(2),
    revenue,
    repGain,
    quoteZh: guest ? guestQuote(guest, ctx) : '',
    quoteEn: guest ? guestQuote(guest, ctx) : ''
  };
}

function courseOptions(st, courseId) {
  const allow = new Set(COURSE_META[courseId].dishIds);
  const guests = ensureGuests(st);
  const guest = guests[courseId];
  const tierRank = { perfect: 3, good: 2, plain: 1 };
  const raw = allEntries(st)
    .flatMap((entry) => dishesFor(entry.catch, null, entry.catch.look)
      .filter((dish) => allow.has(dish.id))
      .map((dish) => {
        const ev = evaluateCourse(courseId, entry, dish, guest);
        return {
          entry,
          dish,
          ev,
          rank: (tierRank[ev.matchTier] || 1) * 1000 + ev.score * 100 + ev.revenue * 0.02 + (entry.catch.q || 0) * 0.25
        };
      }))
    .sort((a, b) => b.rank - a.rank);

  // Deduplicate identical (speciesId + dishId + source) keepsakes while keeping up to 5 clear choices
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const sig = `${item.entry.catch.id}:${item.dish.id}:${Math.round((item.entry.catch.q || 0) / 5)}`;
    if (seen.has(sig) && raw.length > 5) continue;
    seen.add(sig);
    out.push(item);
    if (out.length >= 5) break;
  }
  return out;
}

function hasStarterBasketComplete(st) {
  const existing = new Set((st.complimentaryStock || []).map((x) => x && x.id).filter(Boolean));
  return TRIAL_STOCK.every((spec) => existing.has(spec.id));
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

function autoCurate(st, { seedIfNeeded = true, overwrite = true } = {}) {
  if (seedIfNeeded) {
    const hasAll = COURSE_ORDER.every((courseId) => courseOptions(st, courseId).length > 0);
    if (!hasAll) seedTrialStock(st);
  }
  const entries = allEntries(st);
  sanitizeMenu(st, entries);

  // Order courses with fewest perfect options first (soup -> appetizer -> main) so no fish conflicts
  const solveOrder = ['soup', 'appetizer', 'main'];
  const used = new Set();
  if (!overwrite) {
    for (const cid of COURSE_ORDER) {
      const cur = getSelection(st, cid, entries);
      if (cur) used.add(cur.entry.key);
    }
  }

  let changed = false;
  for (const courseId of solveOrder) {
    if (!overwrite && getSelection(st, courseId, entries)) continue;
    let opts = courseOptions(st, courseId);
    if (!opts.length && seedIfNeeded) {
      seedTrialStock(st);
      opts = courseOptions(st, courseId);
    }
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

function rewardClaim(st, rewardId) {
  if (st.claimedRewards[rewardId]) return null;
  let msg = '';
  if (rewardId === 'masterChum') {
    profile.chum = (profile.chum || 0) + 4;
    msg = tr('🧺 已领秘制大师窝料 ×4！', '🧺 Claimed Master Chum ×4!');
  } else if (rewardId === 'liveBaitBox') {
    baitBucket.add('horsemackerel', 2);
    baitBucket.add('mackerel', 1);
    msg = tr('🪣 稀有鲜活饵鱼礼盒已送入增氧饵桶！', '🪣 Rare live bait box sent to your aerated bucket!');
  } else if (rewardId === 'shopkeeperBadge') {
    st.badgeTitle = tr('渔庄掌灯掌柜', 'Lantern Steward');
    msg = tr('🎖️ 已佩得「渔庄掌灯掌柜」专属徽记！', '🎖️ Earned the Lantern Steward crest!');
  }
  st.claimedRewards[rewardId] = Date.now();
  save();
  return msg;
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
    return { ok: false, error: tr('请先为三桌客人都配好菜再掌灯开席。', 'Please plate all 3 guest tables before serving.') };
  }

  const nightServed = st.night || 1;
  const before = getLevelInfo(st.reputation || 0);
  const results = resolved.map(({ courseId, entry, dish }) => evaluateCourse(courseId, entry, dish, guests[courseId]));
  const totalCoins = results.reduce((sum, x) => sum + x.revenue, 0);
  const repGain = results.reduce((sum, x) => sum + x.repGain, 0);
  const overall = +(results.reduce((sum, x) => sum + x.score, 0) / results.length).toFixed(1);

  profile.coins += totalCoins;
  st.reputation = (st.reputation || 0) + repGain;
  st.openCount = (st.openCount || 0) + 1;
  st.starsBest = Math.max(st.starsBest || 0, overall);
  st.tutorialSeen = true;

  const after = getLevelInfo(st.reputation || 0);
  st.lastResult = {
    at: Date.now(),
    nightServed,
    overall,
    totalCoins,
    repGain,
    afterRep: st.reputation,
    beforeLevel: before.level,
    afterLevel: after.level,
    afterTitleZh: after.zh,
    afterTitleEn: after.en,
    results
  };
  st.serviceLog = [
    {
      at: st.lastResult.at,
      nightServed,
      overall,
      coins: totalCoins,
      repGain,
      titleZh: after.zh,
      titleEn: after.en
    },
    ...(st.serviceLog || [])
  ].slice(0, 8);

  // Advance to next night with 3 fresh guests & clean plates ready for next pairing
  st.night = Math.max(1, nightServed + 1);
  st.guests = generateGuests(st.night);
  st.menu = { appetizer: null, main: null, soup: null };
  save();

  return { ok: true, result: st.lastResult };
}

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
#ui .modal > .paper.izk-paper {
  position: relative;
  min-height: 0;
  min-width: 0;
  width: min(1140px, 100%) !important;
  max-height: calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 16px);
  overflow: hidden;
  display: flex;
  flex-direction: column;
  padding: 14px 16px max(12px, env(safe-area-inset-bottom, 0px));
  border-radius: 28px;
  background:
    radial-gradient(circle at 15% 0%, rgba(255, 253, 248, .98), rgba(244, 250, 255, .94) 42%, color-mix(in srgb, var(--sl-bg, #eef5fc) 90%, #fffdf8) 100%);
  box-shadow: 0 28px 80px -20px rgba(18, 38, 58, .36), inset 0 1px 0 rgba(255,255,255,.92);
}
#ui .modal > .paper.izk-paper > .x {
  position: absolute;
  float: none;
  margin: 0;
  top: 14px;
  right: 16px;
  width: 42px;
  height: 42px;
  border-radius: 999px;
  z-index: 8;
  background: rgba(235, 243, 250, .95);
  color: #244562;
  box-shadow: 0 8px 20px -12px rgba(24, 48, 72, .45), inset 0 1px 0 rgba(255,255,255,.9);
}
#ui .modal > .paper.izk-paper > .x:hover {
  background: #dcebfb;
  color: #13283b;
}
#ui .modal > .paper.izk-paper button {
  min-height: 40px;
  min-width: 44px;
}

.izk-shell {
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  max-height: 100%;
  overflow: hidden;
  color: #1e3b52;
  font-family: var(--serif, "Noto Serif SC", "Songti SC", "PingFang SC", "Microsoft YaHei", serif);
  font-size: 13px;
  line-height: 1.52;
}
.izk-scroll {
  flex: 1 1 auto;
  min-height: 0;
  min-width: 0;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
  touch-action: pan-y;
  overscroll-behavior: contain;
  padding-right: 4px;
  padding-bottom: 12px;
}
.izk-scroll::-webkit-scrollbar { width: 8px; }
.izk-scroll::-webkit-scrollbar-thumb {
  border-radius: 999px;
  background: rgba(116, 152, 184, .30);
}

/* ---------- Hero Header ---------- */
.izk-hero {
  position: relative;
  overflow: hidden;
  padding: 14px 56px 14px 16px;
  border-radius: 22px;
  background:
    linear-gradient(132deg, rgba(255, 252, 245, .95) 0%, rgba(239, 247, 253, .92) 55%, rgba(229, 240, 250, .90) 100%);
  border: 1px solid rgba(182, 204, 224, .44);
  box-shadow: 0 14px 34px -24px rgba(24, 48, 70, .38), inset 0 1px 0 rgba(255,255,255,.9);
}
.izk-lantern-cluster {
  position: absolute;
  top: -10px;
  right: 54px;
  width: 96px;
  height: 96px;
  object-fit: contain;
  pointer-events: none;
  opacity: .92;
  filter: drop-shadow(0 8px 18px rgba(226, 132, 46, .28));
}
.izk-hero-grid {
  position: relative;
  z-index: 1;
  display: grid;
  grid-template-columns: 168px minmax(0, 1fr);
  align-items: center;
  gap: 14px;
}
.izk-signboard-plaque {
  position: relative;
  width: 168px;
  aspect-ratio: 3 / 2;
  border-radius: 15px;
  overflow: hidden;
  background: radial-gradient(circle at 50% 42%, rgba(56, 36, 22, .28), rgba(20, 34, 48, .08));
  box-shadow: 0 12px 26px -16px rgba(24, 38, 52, .48);
}
.izk-signboard-plaque img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.izk-signboard-calligraphy {
  position: absolute;
  left: 52%;
  top: 40%;
  transform: translate(-50%, -50%);
  padding: 2px 8px;
  font: 800 14px/1.15 "Noto Serif SC", "Songti SC", "STSong", Georgia, serif;
  letter-spacing: .14em;
  color: #fff3d1;
  text-shadow: 0 1px 2px rgba(18, 9, 4, .95), 0 0 10px rgba(235, 176, 84, .52);
  white-space: nowrap;
  pointer-events: none;
}
.izk-hero-main {
  display: flex;
  flex-direction: column;
  gap: 7px;
  min-width: 0;
}
.izk-hero-toprow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  padding-right: 76px;
}
.izk-hero-toprow h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.22;
  color: #1b364d;
}
.izk-guide-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 40px;
  padding: 0 14px;
  border: 1px solid rgba(196, 152, 82, .38);
  border-radius: 999px;
  background: linear-gradient(180deg, #fffaf0, #faecd3);
  color: #7c4d15;
  font: 700 12.5px/1 inherit;
  cursor: pointer;
  box-shadow: 0 6px 16px -10px rgba(140, 88, 22, .35);
  transition: transform .2s cubic-bezier(.34, 1.56, .64, 1), background .18s;
}
.izk-guide-pill:hover {
  transform: translateY(-1px) scale(1.02);
  background: linear-gradient(180deg, #fffdf7, #f7e2bc);
}
.izk-guide-pill.on {
  background: linear-gradient(180deg, #f6dfb2, #eec987);
  color: #5f3809;
}
.izk-hero-desc {
  margin: 0;
  color: #4d6b84;
  font-size: 12.5px;
  line-height: 1.48;
}
.izk-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.izk-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 27px;
  padding: 2px 11px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .78);
  color: #36556e;
  font-size: 12px;
  font-weight: 700;
  box-shadow: inset 0 1px 0 rgba(255,255,255,.85);
}
.izk-pill.gold { background: #fbf0d8; color: #7e5219; }
.izk-pill.mint { background: #dff5eb; color: #19644b; }
.izk-pill.sky  { background: #e2effb; color: #235784; }
.izk-pill.warm { background: #fcebe2; color: #964526; }

.izk-rep-inline {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-height: 27px;
  padding: 2px 11px;
  border-radius: 999px;
  background: rgba(255, 255, 255, .82);
  color: #35546d;
  font-size: 12px;
  font-weight: 650;
}
.izk-rep-bar {
  width: 68px;
  height: 7px;
  border-radius: 999px;
  background: rgba(182, 204, 222, .45);
  overflow: hidden;
}
.izk-rep-bar > i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #6ab2df, #e2b15c);
}

/* ---------- 3-Step Interactive Beginner Tutorial Banner ---------- */
.izk-tutorial {
  margin-top: 11px;
  padding: 13px 15px;
  border-radius: 20px;
  background: linear-gradient(135deg, rgba(255, 251, 242, .97), rgba(242, 249, 255, .96));
  border: 1px solid rgba(218, 184, 126, .46);
  box-shadow: 0 14px 32px -24px rgba(120, 82, 28, .28);
}
.izk-tut-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.izk-tut-head b {
  font-size: 15px;
  color: #6e4511;
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.izk-tut-close {
  height: 40px;
  padding: 0 14px;
  border: 0;
  border-radius: 999px;
  background: rgba(235, 243, 250, .92);
  color: #2b4d69;
  font: 700 12px/1 inherit;
  cursor: pointer;
}
.izk-tut-close:hover { background: #d8e9f8; }
.izk-tut-steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.izk-tut-card {
  padding: 11px 12px;
  border-radius: 16px;
  background: rgba(255, 255, 255, .88);
  border: 1px solid rgba(196, 214, 230, .48);
}
.izk-tut-card h4 {
  margin: 0 0 5px;
  font-size: 13.5px;
  color: #1c3d57;
}
.izk-tut-card p {
  margin: 0;
  font-size: 12px;
  line-height: 1.52;
  color: #4b6982;
}

/* ---------- Celebratory Tasting Bill Spotlight ---------- */
@keyframes izkSpotlightPop {
  from { opacity: 0; transform: translateY(-8px) scale(.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.izk-spotlight {
  margin-top: 12px;
  padding: 15px 16px;
  border-radius: 22px;
  background:
    linear-gradient(135deg, rgba(255, 249, 235, .98) 0%, rgba(255, 253, 248, .97) 52%, rgba(236, 248, 243, .96) 100%);
  border: 1.5px solid rgba(224, 176, 94, .62);
  box-shadow: 0 20px 46px -22px rgba(142, 92, 20, .34), inset 0 1px 0 #ffffff;
  animation: izkSpotlightPop .32s cubic-bezier(.34, 1.56, .64, 1) both;
}
.izk-spot-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.izk-spot-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.izk-spot-title h3 {
  margin: 0;
  font-size: 18px;
  color: #6b3f0d;
}
.izk-spot-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 10px;
  padding: 10px 12px;
  border-radius: 16px;
  background: rgba(255, 255, 255, .82);
}
.izk-spot-coins {
  font-size: 16px;
  font-weight: 800;
  color: #8a520f;
  padding: 4px 12px;
  border-radius: 999px;
  background: linear-gradient(180deg, #fdefce, #f8dca2);
}
.izk-spot-rep {
  flex: 1 1 240px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 12px;
  color: #3d5c75;
}
.izk-progress {
  height: 9px;
  border-radius: 999px;
  background: rgba(189, 209, 224, .44);
  overflow: hidden;
}
.izk-progress > i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #5eb59c, #e5ad4f);
}
.izk-result-list {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin-top: 10px;
}
.izk-result {
  padding: 11px 12px;
  border-radius: 16px;
  background: rgba(255, 255, 255, .90);
  border: 1px solid rgba(206, 219, 232, .58);
}
.izk-result-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 12px;
  font-weight: 700;
  color: #35556f;
}
.izk-result h5 {
  margin: 6px 0 5px;
  font-size: 14px;
  color: #1c3a52;
}
.izk-result blockquote {
  margin: 7px 0 0;
  padding: 6px 9px;
  border-radius: 10px;
  background: rgba(245, 250, 254, .92);
  color: #46657e;
  font-size: 12px;
  line-height: 1.48;
}
.izk-spot-gifts {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 9px 12px;
  border-radius: 15px;
  background: linear-gradient(90deg, rgba(221, 245, 234, .92), rgba(252, 242, 217, .92));
  border: 1px solid rgba(116, 192, 158, .48);
}

/* ---------- 3 Seated Tables Pairing Grid ---------- */
.izk-tables-sec {
  margin-top: 12px;
}
.izk-section-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 9px;
}
.izk-section-title h3 {
  margin: 0;
  font-size: 16px;
  color: #1c3a52;
}
.izk-note {
  color: #5b7890;
  font-size: 12px;
}

.izk-course-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 11px;
  align-items: start;
}
.izk-course {
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 0;
  padding: 12px;
  border-radius: 22px;
  background: rgba(255, 255, 255, .78);
  border: 1px solid rgba(184, 206, 226, .46);
  box-shadow: 0 14px 30px -24px rgba(20, 46, 68, .42);
}
.izk-course.plated {
  border-color: rgba(114, 178, 152, .62);
  background: linear-gradient(180deg, rgba(252, 255, 253, .90), rgba(244, 251, 248, .86));
}

/* Guest Header inside Table Column */
.izk-seat-guest {
  padding: 11px 12px;
  border-radius: 17px;
  background: linear-gradient(145deg, rgba(255, 252, 245, .96), rgba(242, 248, 254, .94));
  border: 1px solid rgba(208, 194, 168, .42);
}
.izk-seat-kicker {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11.5px;
  font-weight: 750;
  color: #7c5826;
  margin-bottom: 6px;
}
.izk-guest-row {
  display: flex;
  align-items: center;
  gap: 9px;
}
.izk-guest-avatar {
  flex: 0 0 auto;
  width: 40px;
  height: 40px;
  border-radius: 13px;
  display: grid;
  place-items: center;
  font-size: 21px;
  background: linear-gradient(145deg, #fff6e3, #e6f1fb);
  box-shadow: inset 0 1px 0 #ffffff, 0 4px 10px -6px rgba(28, 52, 74, .28);
}
.izk-guest-who {
  min-width: 0;
  flex: 1 1 auto;
}
.izk-guest-who b {
  display: block;
  font-size: 15px;
  color: #1b3850;
  line-height: 1.25;
}
.izk-guest-who span {
  display: block;
  font-size: 11.5px;
  color: #5b7890;
  margin-top: 1px;
}
.izk-cravings {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 8px;
}
.izk-crave {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  line-height: 1.35;
}
.izk-crave.sea { background: #dff0fc; color: #195685; }
.izk-crave.river { background: #def4e9; color: #186349; }
.izk-crave.dish { background: #fdf0e4; color: #8f441e; }

/* Plated Dish Slot */
.izk-slot-empty {
  padding: 12px;
  border-radius: 16px;
  background: rgba(242, 248, 253, .88);
  border: 1.5px dashed rgba(158, 188, 214, .72);
  text-align: center;
}
.izk-slot-empty b {
  display: block;
  font-size: 13px;
  color: #2b4e6b;
}
.izk-slot-empty p {
  margin: 4px 0 0;
  font-size: 11.5px;
  color: #607d96;
}
.izk-slot-empty .izk-btn {
  margin-top: 9px;
  width: 100%;
  justify-content: center;
}

.izk-selection {
  padding: 10px;
  border-radius: 17px;
  background: linear-gradient(180deg, #ffffff, #f2f9f6);
  border: 1.5px solid rgba(98, 174, 144, .62);
  box-shadow: 0 12px 24px -18px rgba(24, 92, 68, .38);
}
.izk-sel-top {
  display: flex;
  align-items: center;
  gap: 10px;
}
.izk-sel-art {
  position: relative;
  flex: 0 0 84px;
  width: 84px;
  height: 60px;
  border-radius: 12px;
  overflow: hidden;
  background: linear-gradient(135deg, #e5eff8, #f7fafc);
}
.izk-sel-art img,
.izk-opt-art img {
  position: relative;
  z-index: 1;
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
  font-size: 20px;
}
.izk-sel-info {
  flex: 1 1 auto;
  min-width: 0;
}
.izk-sel-tag {
  font-size: 11px;
  font-weight: 750;
  color: #19684d;
}
.izk-sel-info h5 {
  margin: 2px 0 3px;
  font-size: 14px;
  color: #18364e;
  line-height: 1.25;
}
.izk-sel-sub {
  font-size: 11.5px;
  color: #56738c;
}
.izk-sel-foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 8px;
}
.izk-clear-btn {
  height: 40px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: rgba(233, 242, 250, .92);
  color: #365875;
  font: 650 12px/1 inherit;
  cursor: pointer;
}
.izk-clear-btn:hover { background: #d6e7f7; }

/* Candidate Dish Options */
.izk-opt-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
  font-weight: 700;
  color: #5b7890;
  padding: 0 2px;
}
.izk-options {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.izk-option {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  text-align: left;
  padding: 9px 10px;
  border-radius: 15px;
  background: rgba(247, 251, 255, .95);
  border: 1px solid rgba(192, 212, 228, .55);
  cursor: pointer;
  transition: transform .18s cubic-bezier(.34, 1.56, .64, 1), box-shadow .18s, border-color .18s, background .18s;
}
.izk-option:hover {
  transform: translateY(-1.5px);
  box-shadow: 0 12px 24px -18px rgba(24, 52, 78, .48);
  border-color: rgba(124, 172, 214, .75);
}
.izk-option.tier-perfect {
  background: linear-gradient(135deg, rgba(255, 252, 242, .98), rgba(241, 252, 247, .96));
  border-color: rgba(222, 179, 98, .66);
}
.izk-option.on {
  border-width: 1.5px;
  border-color: #3d8c72;
  box-shadow: 0 10px 24px -16px rgba(32, 106, 82, .48);
}
.izk-opt-main {
  display: flex;
  align-items: center;
  gap: 9px;
}
.izk-opt-art {
  position: relative;
  flex: 0 0 64px;
  width: 64px;
  height: 48px;
  border-radius: 10px;
  overflow: hidden;
  background: linear-gradient(135deg, #e5eff8, #f7fafc);
}
.izk-opt-txt {
  flex: 1 1 auto;
  min-width: 0;
}
.izk-opt-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.izk-opt-title h5 {
  margin: 0;
  font-size: 13.5px;
  font-weight: 750;
  color: #1a3850;
  line-height: 1.25;
}
.izk-coin-est {
  flex: 0 0 auto;
  font-size: 11.5px;
  font-weight: 750;
  color: #875314;
  background: rgba(251, 238, 209, .85);
  padding: 2px 8px;
  border-radius: 999px;
}
.izk-opt-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 3px;
  font-size: 11px;
  color: #58758e;
}
.izk-match-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 5px;
}
.izk-match-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 800;
  line-height: 1.35;
}
.izk-match-pill.perfect {
  background: linear-gradient(90deg, #fdefcb, #ddf5e9);
  color: #6e450c;
  box-shadow: inset 0 0 0 1px rgba(216, 168, 76, .42);
}
.izk-match-pill.good {
  background: #e3f1fc;
  color: #1f5887;
}
.izk-match-pill.plain {
  background: #eef3f8;
  color: #557086;
}

.izk-score {
  position: relative;
  height: 8px;
  border-radius: 999px;
  overflow: hidden;
  background: rgba(203, 216, 229, .44);
}
.izk-score > b {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, #f5cf7b, #e8a246);
}

.izk-buff-emblem {
  width: 17px;
  height: 17px;
  object-fit: contain;
  vertical-align: middle;
  flex: none;
}

/* ---------- Compact Collapsible Sections ---------- */
.izk-fold {
  margin-top: 10px;
  border-radius: 18px;
  background: rgba(255, 255, 255, .74);
  border: 1px solid rgba(186, 206, 224, .44);
  overflow: hidden;
}
.izk-fold-toggle {
  width: 100%;
  min-height: 42px;
  padding: 8px 14px;
  border: 0;
  background: transparent;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #23435d;
  font: 700 13px/1.3 inherit;
  cursor: pointer;
}
.izk-fold-toggle:hover {
  background: rgba(235, 244, 252, .65);
}
.izk-fold-body {
  padding: 4px 14px 13px;
}
.izk-reward-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 9px;
}
.izk-reward {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 8px;
  padding: 11px 12px;
  border-radius: 15px;
  background: rgba(247, 251, 255, .92);
  border: 1px solid rgba(192, 212, 228, .48);
}
.izk-reward.ready {
  background: linear-gradient(180deg, #fffdf6, #eefaf4);
  border-color: rgba(112, 188, 152, .58);
}
.izk-history {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.izk-history-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 8px 11px;
  border-radius: 13px;
  background: rgba(246, 250, 254, .9);
  font-size: 12px;
}

/* ---------- Non-Overlapping Sticky Bottom Action Bar ---------- */
.izk-footer {
  flex: 0 0 auto;
  position: sticky;
  bottom: 0;
  z-index: 4;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 6px;
  padding: 9px 0 max(4px, env(safe-area-inset-bottom, 0px));
  border-top: 1px solid rgba(186, 206, 224, .46);
  background: linear-gradient(180deg, rgba(244, 250, 255, .92), rgba(246, 251, 255, .98));
}
.izk-btnrow {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.izk-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 42px;
  padding: 0 16px;
  border: 0;
  border-radius: 999px;
  cursor: pointer;
  font: 750 13px/1.15 inherit;
  color: #274863;
  background: rgba(231, 241, 250, .96);
  box-shadow: 0 10px 24px -16px rgba(24, 52, 76, .42), inset 0 1px 0 rgba(255,255,255,.85);
  transition: transform .2s cubic-bezier(.34, 1.56, .64, 1), background .18s, box-shadow .18s;
}
.izk-btn:hover:not([disabled]) {
  transform: translateY(-1px) scale(1.018);
}
.izk-btn:active:not([disabled]) {
  transform: scale(.96);
}
.izk-btn.primary {
  color: #6b3d08;
  font-size: 14px;
  padding: 0 20px;
  background: linear-gradient(180deg, #ffefc9, #f4c97d);
  box-shadow: 0 12px 28px -12px rgba(184, 118, 24, .52), inset 0 1px 0 #fffdf7;
}
.izk-btn.primary:hover:not([disabled]) {
  background: linear-gradient(180deg, #fff4d8, #f7d28d);
}
.izk-btn.mint {
  color: #165e45;
  background: linear-gradient(180deg, #e3f8ee, #bfead6);
}
.izk-btn.warm {
  color: #7c4812;
  background: linear-gradient(180deg, #fff5df, #f9dfb0);
}
.izk-btn.ghost {
  color: #4d6b84;
  background: rgba(241, 247, 252, .94);
}
.izk-btn[disabled] {
  opacity: .56;
  cursor: not-allowed;
  transform: none !important;
  box-shadow: none;
}

@media (max-width: 960px) {
  .izk-tut-steps,
  .izk-course-grid,
  .izk-result-list,
  .izk-reward-row {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 740px) and (min-height: 501px) {
  #ui .modal > .paper.izk-paper {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    width: 100vw !important;
    max-height: calc(100dvh - env(safe-area-inset-top, 0px) - 8px);
    border-radius: 24px 24px 0 0;
    padding: 12px 12px max(16px, calc(10px + env(safe-area-inset-bottom, 0px)));
    margin: 0;
  }
  #ui .modal > .paper.izk-paper > .x {
    top: 10px;
    right: 10px;
    width: 44px;
    height: 44px;
  }
  .izk-shell {
    max-height: 100%;
  }
  .izk-hero {
    padding: 11px 52px 11px 12px;
  }
  .izk-hero-grid {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .izk-hero-toprow {
    padding-right: 0;
  }
  .izk-signboard-plaque {
    width: min(160px, 52vw);
  }
  .izk-lantern-cluster {
    width: 64px;
    height: 64px;
    right: 48px;
    top: -6px;
    opacity: .8;
  }
  .izk-footer {
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
    padding-top: 8px;
  }
  .izk-btnrow {
    width: 100%;
  }
  .izk-btnrow > .izk-btn {
    flex: 1 1 auto;
    padding: 0 10px;
    font-size: 12.5px;
  }
}
@media (max-width: 480px) {
  .izk-hero {
    padding: 10px 50px 10px 11px;
    border-radius: 18px;
  }
  .izk-signboard-plaque {
    display: none;
  }
  .izk-hero-toprow h2 {
    font-size: 17px;
  }
  .izk-hero-desc {
    display: none;
  }
  .izk-badges {
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    touch-action: pan-x;
    scrollbar-width: none;
    padding-bottom: 2px;
  }
  .izk-badges::-webkit-scrollbar { display: none; }
  .izk-badges > * { flex: 0 0 auto; white-space: nowrap; }
  .izk-course-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 9px;
  }
  .izk-course {
    padding: 10px;
    border-radius: 18px;
  }
  .izk-btn {
    min-height: 40px;
  }
}
@media (max-height: 500px) {
  #ui .modal > .paper.izk-paper {
    position: relative;
    inset: auto;
    width: min(1080px, 100%) !important;
    max-height: calc(100dvh - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 14px);
    border-radius: 20px;
    padding: 8px 12px max(10px, env(safe-area-inset-bottom, 0px));
    margin: 0;
  }
  #ui .modal > .paper.izk-paper > .x {
    top: 8px;
    right: 10px;
    width: 44px;
    height: 44px;
  }
  .izk-shell {
    max-height: 100%;
    min-height: 0;
  }
  .izk-hero {
    padding: 8px 50px 8px 12px;
    border-radius: 15px;
  }
  .izk-signboard-plaque,
  .izk-lantern-cluster,
  .izk-hero-desc {
    display: none;
  }
  .izk-hero-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
  }
  .izk-hero-toprow {
    padding-right: 0;
    gap: 6px 8px;
  }
  .izk-hero-toprow h2 {
    font-size: 16.5px;
  }
  .izk-badges {
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    -webkit-overflow-scrolling: touch;
    touch-action: pan-x;
    scrollbar-width: none;
    gap: 5px;
  }
  .izk-badges::-webkit-scrollbar { display: none; }
  .izk-badges > * { flex: 0 0 auto; white-space: nowrap; }
  .izk-tables-sec {
    margin-top: 8px;
  }
  .izk-section-title {
    margin-bottom: 6px;
  }
  .izk-course-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
    overflow: visible;
  }
  .izk-course {
    padding: 8px 9px;
    gap: 6px;
    border-radius: 16px;
  }
  .izk-opt-art {
    flex: 0 0 46px;
    width: 46px;
    height: 36px;
  }
  .izk-sel-art {
    flex: 0 0 56px;
    width: 56px;
    height: 42px;
  }
  .izk-footer {
    flex-direction: row;
    flex-wrap: nowrap;
    align-items: center;
    justify-content: space-between;
    overflow-x: auto;
    scrollbar-width: none;
    gap: 5px;
    margin-top: 4px;
    padding: 6px 0 max(10px, env(safe-area-inset-bottom, 0px));
  }
  .izk-footer::-webkit-scrollbar { display: none; }
  .izk-btnrow {
    width: auto;
    flex-wrap: nowrap;
    gap: 5px;
    flex: 0 0 auto;
  }
  .izk-btn {
    min-height: 40px;
    padding: 0 10px;
    font-size: 11.5px;
    white-space: nowrap;
    flex: 0 0 auto;
  }
  .izk-btn.primary {
    padding: 0 12px;
    font-size: 12px;
  }
}
@media (max-height: 500px) and (max-width: 600px) {
  .izk-course-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (prefers-reduced-motion: reduce) {
  .izk-btn, .izk-option, .izk-spotlight {
    transition: none !important;
    animation: none !important;
  }
}
`;
  document.head.append(st);
}

function scoreBar(score) {
  const pct = clamp((Number(score) || 0) / 5, 0, 1) * 100;
  return h('div', { class: 'izk-score', 'aria-hidden': 'true' },
    h('b', { style: { clipPath: `inset(0 ${100 - pct}% 0 0 round 999px)` } })
  );
}

function buffEmblemNode(buffKind, fallbackIcon = '✨', size = 17) {
  const src = buffEmblemUrl(buffKind);
  if (!src) return fallbackIcon;
  return h('span', { style: { display: 'inline-flex', alignItems: 'center' } },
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
}

function dishThumb(dishId, cls) {
  const src = dishCardUrl(dishId);
  return h('span', { class: cls },
    h('span', { class: 'izk-card-fallback' }, '🏮'),
    src
      ? h('img', { src, alt: '', loading: 'lazy', onerror: (e) => { e.currentTarget.remove(); } })
      : null
  );
}

function matchPillNode(ev) {
  return h('span', { class: `izk-match-pill ${ev.matchTier}` }, zhNow() ? ev.pillZh : ev.pillEn);
}

function selectionCard(sel, guest, onClear) {
  const c = sel.entry.catch;
  const dish = sel.dish;
  const ev = evaluateCourse(guest.course, sel.entry, dish, guest);
  return h('div', { class: 'izk-selection' },
    h('div', { class: 'izk-sel-top' },
      dishThumb(dish.id, 'izk-sel-art'),
      h('div', { class: 'izk-sel-info' },
        h('div', { class: 'izk-sel-tag' }, tr('✓ 已定席上桌', '✓ Plated for Guest')),
        h('h5', {}, dishLabel(dish, c)),
        h('div', { class: 'izk-sel-sub' },
          `${waterBadgeText(c)} · ${fishName(c)} (Fida ${c.q}) · ${tr('预估', 'Est.')} +${fmt(ev.revenue)} ${tr('金币', 'coins')}`)
      )
    ),
    h('div', { class: 'izk-sel-foot' },
      matchPillNode(ev),
      h('button', {
        class: 'izk-clear-btn',
        type: 'button',
        onclick: onClear
      }, tr('撤下重选', 'Change'))
    )
  );
}

function choiceCard(st, courseId, opt, repaint) {
  const current = st.menu[courseId];
  const active = !!(current && current.entryKey === opt.entry.key && current.dishId === opt.dish.id);
  const c = opt.entry.catch;
  const ev = opt.ev;
  return h('button', {
    type: 'button',
    class: `izk-option tier-${ev.matchTier}${active ? ' on' : ''}`,
    onclick: () => {
      initAudio();
      sfx.click && sfx.click();
      st.menu[courseId] = { entryKey: opt.entry.key, dishId: opt.dish.id };
      save();
      repaint();
    }
  },
  h('div', { class: 'izk-opt-main' },
    dishThumb(opt.dish.id, 'izk-opt-art'),
    h('div', { class: 'izk-opt-txt' },
      h('div', { class: 'izk-opt-title' },
        h('h5', {}, dishLabel(opt.dish, c)),
        h('span', { class: 'izk-coin-est' }, `🪙 +${fmt(ev.revenue)}`)
      ),
      h('div', { class: 'izk-opt-meta' },
        h('span', {}, waterBadgeText(c)),
        h('span', {}, `· ${fishName(c)} Fida ${c.q}`),
        h('span', {}, `· ${opt.entry.label}`))
    )
  ),
  h('div', { class: 'izk-match-row' },
    matchPillNode(ev),
    active ? h('span', { style: { fontSize: '11.5px', fontWeight: '750', color: '#19684d' } }, tr('✓ 当前上桌', '✓ Plated')) : null
  ));
}

function renderSeatedTable(st, courseId, ui, repaint) {
  const meta = COURSE_META[courseId];
  const guests = ensureGuests(st);
  const guest = guests[courseId];
  const entries = allEntries(st);
  const picked = getSelection(st, courseId, entries);
  const opts = courseOptions(st, courseId);
  const dishCravings = guestCravingDishesText(guest);

  const guestCard = h('div', { class: 'izk-seat-guest' },
    h('div', { class: 'izk-seat-kicker' },
      h('span', {}, `${meta.icon} ${zhNow() ? meta.seatZh : meta.seatEn}`),
      h('span', { style: { color: picked ? '#19684d' : '#8b6328' } },
        picked ? tr('✓ 已备妥', '✓ Ready') : tr('待点菜', 'Waiting'))
    ),
    h('div', { class: 'izk-guest-row' },
      h('div', { class: 'izk-guest-avatar', 'aria-hidden': 'true' }, guest.avatar || '🏮'),
      h('div', { class: 'izk-guest-who' },
        h('b', {}, zhNow() ? guest.nameZh : guest.nameEn),
        h('span', {}, `“${zhNow() ? guest.prefZh : guest.prefEn}”`)
      )
    ),
    h('div', { class: 'izk-cravings' },
      h('span', { class: `izk-crave ${guest.water === 'salt' ? 'sea' : 'river'}` },
        guest.water === 'salt' ? tr('🌊 偏爱海鲜', '🌊 Craves Seafood') : tr('🌿 偏爱河鲜', '🌿 Craves River Fish')),
      dishCravings && h('span', { class: 'izk-crave dish' },
        tr(`❤️ 点名想吃：${dishCravings}`, `❤️ Craves: ${dishCravings}`))
    )
  );

  let platedSlot = null;
  if (picked) {
    platedSlot = selectionCard(picked, guest, (e) => {
      e.stopPropagation();
      initAudio();
      sfx.click && sfx.click();
      st.menu[courseId] = null;
      save();
      repaint();
    });
  } else if (opts.length > 0) {
    platedSlot = h('div', { class: 'izk-slot-empty' },
      h('b', {}, tr(`🍽️ 点击下方菜牌为「${guest.nameZh}」上菜`, `🍽️ Tap a dish below to serve ${guest.nameEn}`)),
      h('p', {}, tr('挑带「🎯 绝配」标签的菜得分冲五星、赏金翻倍！', 'Pick dishes tagged 🎯 Perfect Match for 5★ and double coins!'))
    );
  } else {
    platedSlot = h('div', { class: 'izk-slot-empty' },
      h('b', {}, tr('塘里暂无可做此席的鲜鱼', 'No pond fish ready for this table yet')),
      h('p', {}, tr('无需先去钓鱼，免费领一篮开业鲜鱼即可直接试玩配菜！', 'Claim a free starter fish basket right here to start pairing immediately!')),
      h('button', {
        type: 'button',
        class: 'izk-btn primary izk-inline-gift-btn',
        onclick: () => {
          initAudio();
          sfx.coin && sfx.coin();
          seedTrialStock(st);
          if (ui.toast) {
            ui.toast(tr('🧺 已免费备齐开业鲜鱼篮！快看下方带「🎯 绝配」的菜牌点单吧！', '🧺 Starter fish basket ready! Pick a 🎯 Perfect Match dish below!'));
          }
          repaint();
        }
      }, tr('🧺 免费领取开业鲜鱼篮（立即试玩）', '🧺 Free Starter Fish Basket (Play Now)'))
    );
  }

  return h('div', { class: `izk-course${picked ? ' plated' : ''}`, 'data-course': courseId },
    guestCard,
    platedSlot,
    opts.length > 0 && h('div', { class: 'izk-opt-header' },
      h('span', {}, tr('可选入席菜牌（点选上桌）', 'Candidate Dishes (Tap to Plate)')),
      h('span', {}, `${opts.length} ${tr('道可选', 'options')}`)
    ),
    opts.length > 0 && h('div', { class: 'izk-options' },
      opts.map((opt) => choiceCard(st, courseId, opt, repaint))
    )
  );
}

function renderTutorialBanner(st, viewState, repaint) {
  if (!viewState.tutorialOpen) return null;
  return h('div', { class: 'izk-tutorial', id: 'izk-tutorial-banner' },
    h('div', { class: 'izk-tut-head' },
      h('b', {}, tr('📖 三步玩转深夜渔庄', '📖 3 Easy Steps to Play Night Bistro')),
      h('button', {
        type: 'button',
        class: 'izk-tut-close',
        onclick: () => {
          initAudio();
          sfx.click && sfx.click();
          st.tutorialSeen = true;
          viewState.tutorialOpen = false;
          save();
          repaint();
        }
      }, tr('知道了，收起指引 ▴', 'Got it, collapse ▴'))
    ),
    h('div', { class: 'izk-tut-steps' },
      h('div', { class: 'izk-tut-card' },
        h('h4', {}, tr('① 备鲜（不伤珍鱼）', '① Stock Fresh Fish (Safe)')),
        h('p', {}, tr(
          '用「露天私塘」里养的鱼入菜（室内巨缸加锁鱼王永不消耗；塘里没鱼也能点【🧺 免费领开业鲜鱼篮】直接开玩！）',
          'Borrow fish from your Outdoor Pond (locked Indoor Tank trophies are never touched — pond empty? Tap [🧺 Free Starter Fish Basket] to play right away!).'
        ))
      ),
      h('div', { class: 'izk-tut-card' },
        h('h4', {}, tr('② 看客下菜（对味冲五星）', '② Match Each Guest (5★)')),
        h('p', {}, tr(
          '今夜共 3 桌客人（前菜 · 主菜 · 汤品），看每桌客人爱吃河鲜/海鲜与偏爱做法，挑带「🎯 绝配」标签的菜得分与赏金翻倍！',
          '3 seated guests tonight (Appetizer · Main · Soup). Match river/sea & dish cravings — [🎯 Perfect Match] dishes score 5★ and double your coin payout!'
        ))
      ),
      h('div', { class: 'izk-tut-card' },
        h('h4', {}, tr('③ 掌灯开席（赚金币升名庄）', '③ Light Lanterns & Serve')),
        h('p', {}, tr(
          '配齐三道菜点击底部【🏮 掌灯开席】，当场收银、涨口碑星级，解锁秘制大师窝料与稀有活饵礼盒！',
          'Once all 3 tables are plated, tap [🏮 Light Lanterns & Serve] below to collect coins, raise star rank, and claim Master Chum & Live-Bait gifts!'
        ))
      )
    )
  );
}

function renderSpotlightBill(st, viewState, ui, repaint) {
  const last = st.lastResult;
  if (!viewState.spotlightOpen || !last || !Array.isArray(last.results) || !last.results.length) return null;
  const level = getLevelInfo(st.reputation || 0);
  const levelUp = last.afterLevel > last.beforeLevel;
  const readyGifts = pendingRewards(st);

  return h('div', { class: 'izk-spotlight', id: 'izk-spotlight-bill' },
    h('div', { class: 'izk-spot-head' },
      h('div', { class: 'izk-spot-title' },
        h('h3', {}, tr('🎉 今夜席终品评账单', '🎉 Tonight\'s Tasting Bill')),
        h('span', { class: 'izk-pill gold' }, `★ ${last.overall.toFixed(1)}`),
        levelUp && h('span', { class: 'izk-pill mint' },
          tr(`🎊 口碑升星 · ${last.afterTitleZh}`, `🎊 Rank Up · ${last.afterTitleEn}`))
      ),
      h('button', {
        type: 'button',
        class: 'izk-btn ghost',
        onclick: () => {
          initAudio();
          sfx.click && sfx.click();
          viewState.spotlightOpen = false;
          repaint();
        }
      }, tr('🏮 收下银钱 · 迎下一席 ✕', '🏮 Next Night ✕'))
    ),
    h('div', { class: 'izk-spot-summary' },
      h('span', { class: 'izk-spot-coins' }, `🪙 +${fmt(last.totalCoins)} ${tr('金币', 'coins')}`),
      h('div', { class: 'izk-spot-rep' },
        h('span', {}, level.next
          ? tr(
              `口碑 +${last.repGain}（当前 ${st.reputation} / ${level.next.need} · 距升【${level.next.zh}】还差 ${Math.max(0, level.next.need - st.reputation)}）`,
              `Rep +${last.repGain} (${st.reputation}/${level.next.need} toward ${level.next.en})`
            )
          : tr(`口碑 +${last.repGain} · 已登顶【${level.zh}】满星名庄！`, `Rep +${last.repGain} · Max 5-Star Bistro reached!`)),
        h('div', { class: 'izk-progress' },
          h('i', { style: { width: `${Math.round(level.progress * 100)}%` } }))
      )
    ),
    h('div', { class: 'izk-result-list' }, last.results.map((row) => {
      const gName = zhNow() ? (row.guest.nameZh || row.guest.nameEn) : (row.guest.nameEn || row.guest.nameZh);
      return h('div', { class: 'izk-result' },
        h('div', { class: 'izk-result-top' },
          h('span', {}, `${row.guest.avatar || COURSE_META[row.courseId].icon} ${gName}`),
          h('span', { style: { color: '#9c6214' } }, `★ ${row.score.toFixed(1)} · +${fmt(row.revenue)}`)
        ),
        h('h5', {}, dishLabel(row.dish, row.entry.catch)),
        scoreBar(row.score),
        h('blockquote', {}, zhNow() ? row.quoteZh : row.quoteEn)
      );
    })),
    readyGifts.length > 0 && h('div', { class: 'izk-spot-gifts' },
      h('span', { style: { fontWeight: '750', color: '#175b43' } },
        tr(`🎁 升星贺礼已解锁：${readyGifts.map((r) => r.zh).join('、')}`, `🎁 Milestone gift unlocked: ${readyGifts.map((r) => r.en).join(', ')}`)),
      h('div', { class: 'izk-btnrow' }, readyGifts.map((rw) => h('button', {
        type: 'button',
        class: 'izk-btn mint',
        onclick: () => {
          initAudio();
          sfx.coin && sfx.coin();
          const msg = rewardClaim(st, rw.id);
          if (msg && ui.toast) ui.toast(msg);
          ui.renderLedger && ui.renderLedger();
          ui.renderRail && ui.renderRail();
          repaint();
        }
      }, tr(`立即领取 ${rw.icon}`, `Claim ${rw.icon}`))))
    )
  );
}

function renderMilestoneDrawer(st, viewState, ui, repaint) {
  const lv = getLevelInfo(st.reputation || 0).level;
  const ready = pendingRewards(st);
  const claimedCount = REWARD_DEFS.filter((r) => !!st.claimedRewards[r.id]).length;
  const isOpen = viewState.rewardsOpen || (ready.length > 0 && !viewState.spotlightOpen);

  return h('div', { class: 'izk-fold' },
    h('button', {
      type: 'button',
      class: 'izk-fold-toggle',
      onclick: () => {
        initAudio();
        sfx.click && sfx.click();
        viewState.rewardsOpen = !isOpen;
        repaint();
      }
    },
    h('span', {},
      ready.length > 0
        ? tr(`🎁 星级掌柜礼单（有 ${ready.length} 份升星贺礼可领！）`, `🎁 Bistro Milestone Gifts (${ready.length} ready to claim!)`)
        : tr(`🎁 星级掌柜礼单（已领 ${claimedCount}/${REWARD_DEFS.length} · 升星解锁秘制大师窝料与活饵礼盒）`, `🎁 Bistro Milestone Gifts (${claimedCount}/${REWARD_DEFS.length} claimed)`)),
    h('span', { class: 'izk-note' }, isOpen ? tr('收起 ▴', 'Hide ▴') : tr('展开 ▾', 'Show ▾'))),
    isOpen && h('div', { class: 'izk-fold-body' },
      h('div', { class: 'izk-reward-row' }, REWARD_DEFS.map((rw) => {
        const claimed = !!st.claimedRewards[rw.id];
        const canClaim = lv >= rw.level && !claimed;
        return h('div', { class: `izk-reward${canClaim ? ' ready' : ''}` },
          h('div', {},
            h('div', { style: { display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' } },
              h('span', { class: `izk-pill ${canClaim ? 'mint' : 'gold'}` }, `${rw.icon} ★${rw.level}`),
              h('b', { style: { fontSize: '13.5px' } }, zhNow() ? rw.zh : rw.en)
            ),
            h('div', { class: 'izk-note' }, zhNow() ? rw.noteZh : rw.noteEn)
          ),
          canClaim
            ? h('button', {
                type: 'button',
                class: 'izk-btn mint',
                onclick: () => {
                  initAudio();
                  sfx.coin && sfx.coin();
                  const msg = rewardClaim(st, rw.id);
                  if (msg && ui.toast) ui.toast(msg);
                  ui.renderLedger && ui.renderLedger();
                  ui.renderRail && ui.renderRail();
                  repaint();
                }
              }, tr('🎁 立即领取', '🎁 Claim Gift'))
            : h('span', { class: 'izk-note', style: { fontWeight: '700' } },
                claimed ? tr('✓ 已收入囊中', '✓ Claimed') : tr(`🔒 升至 ${rw.level} 星渔庄解锁`, `🔒 Unlocks at ${rw.level}★`))
        );
      }))
    )
  );
}

function renderHistoryDrawer(st, viewState, repaint) {
  const logs = st.serviceLog || [];
  return h('div', { class: 'izk-fold' },
    h('button', {
      type: 'button',
      class: 'izk-fold-toggle',
      onclick: () => {
        initAudio();
        sfx.click && sfx.click();
        viewState.historyOpen = !viewState.historyOpen;
        repaint();
      }
    },
    h('span', {}, tr(
      `📜 往夜席簿（累计掌灯 ${st.openCount || 0} 夜 · 历史最高 ★${(st.starsBest || 0).toFixed(1)}）`,
      `📜 Past Nights Ledger (${st.openCount || 0} nights served · Best ★${(st.starsBest || 0).toFixed(1)})`
    )),
    h('span', { class: 'izk-note' }, viewState.historyOpen ? tr('收起 ▴', 'Hide ▴') : tr('展开 ▾', 'Show ▾'))),
    viewState.historyOpen && h('div', { class: 'izk-fold-body' },
      logs.length
        ? h('div', { class: 'izk-history' }, logs.map((row) => h('div', { class: 'izk-history-row' },
            h('span', {}, new Date(row.at).toLocaleString(zhNow() ? 'zh-CN' : 'en-US', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })),
            h('span', { class: 'izk-pill gold' }, `★ ${Number(row.overall || 0).toFixed(1)}`),
            h('span', { class: 'izk-pill mint' }, `+${fmt(row.coins || 0)} ${tr('金币', 'coins')}`),
            h('span', { class: 'izk-note' }, zhNow() ? row.titleZh : row.titleEn)
          )))
        : h('div', { class: 'izk-note' }, tr('尚未开席记录。配好今夜三桌菜品，点亮灯笼迎客吧！', 'No past nights recorded yet. Plate all 3 tables and light the lanterns!'))
    )
  );
}

export function createIzakaya(ui) {
  injectStyles();

  function repaintFactory(host, close, viewState) {
    return function repaint({ scrollTop = false } = {}) {
      const prevScroll = host.querySelector('.izk-scroll')?.scrollTop || 0;
      const st = ensureState();
      const entries = allEntries(st);
      sanitizeMenu(st, entries);
      const level = getLevelInfo(st.reputation || 0);
      ensureGuests(st);
      const pondN = pondEntries().length;
      const giftN = giftEntries(st).length;
      const rewards = pendingRewards(st);
      const readyCount = COURSE_ORDER.filter((courseId) => !!getSelection(st, courseId, entries)).length;
      const menuReady = readyCount === COURSE_ORDER.length;
      const starterFull = hasStarterBasketComplete(st);

      const heroSection = h('div', { class: 'izk-hero' },
        NIGHT_BISTRO_LANTERNS_URL && h('img', {
          class: 'izk-lantern-cluster',
          src: NIGHT_BISTRO_LANTERNS_URL,
          alt: '',
          loading: 'eager',
          onerror: (e) => { e.currentTarget.remove(); }
        }),
        h('div', { class: 'izk-hero-grid' },
          h('div', { class: 'izk-signboard-plaque' },
            NIGHT_BISTRO_SIGNBOARD_URL && h('img', {
              src: NIGHT_BISTRO_SIGNBOARD_URL,
              alt: tr('深夜渔庄木匾招牌', 'Night Bistro Signboard'),
              loading: 'eager',
              onerror: (e) => { e.currentTarget.remove(); }
            }),
            h('span', { class: 'izk-signboard-calligraphy' }, tr('深夜渔庄', 'NIGHT BISTRO'))
          ),
          h('div', { class: 'izk-hero-main' },
            h('div', { class: 'izk-hero-toprow' },
              h('h2', {}, tr(`🏮 江南深夜渔庄 · 第 ${st.night || 1} 夜`, `🏮 Jiangnan Night Bistro · Night ${st.night || 1}`)),
              h('button', {
                type: 'button',
                class: `izk-guide-pill${viewState.tutorialOpen ? ' on' : ''}`,
                id: 'izk-guide-toggle',
                onclick: () => {
                  initAudio();
                  sfx.click && sfx.click();
                  if (viewState.tutorialOpen) {
                    st.tutorialSeen = true;
                    viewState.tutorialOpen = false;
                    save();
                    repaint();
                  } else {
                    viewState.tutorialOpen = true;
                    repaint({ scrollTop: true });
                  }
                }
              }, tr('📖 玩法指引', '📖 How to Play'))
            ),
            h('p', { class: 'izk-hero-desc' },
              tr(
                '看三桌夜客口味一对一点菜上桌！借露天私塘鲜鱼入席（不消耗真鱼，室内巨缸加锁珍鱼自动跳过）。',
                'Pair dishes 1-on-1 for 3 evening guests! Outdoor pond fish are borrowed safely without being consumed.'
              )
            ),
            h('div', { class: 'izk-badges' },
              h('span', { class: 'izk-pill gold' },
                buffEmblemNode('night_feast', '🏮', 16),
                `★${level.level} · ${zhNow() ? level.zh : level.en}`),
              h('span', { class: 'izk-rep-inline' },
                h('span', {}, level.next
                  ? tr(`口碑 ${st.reputation}/${level.next.need}`, `Rep ${st.reputation}/${level.next.need}`)
                  : tr(`口碑 ${st.reputation} · 满星`, `Rep ${st.reputation} · Max`)),
                h('span', { class: 'izk-rep-bar' }, h('i', { style: { width: `${Math.round(level.progress * 100)}%` } }))
              ),
              h('span', { class: 'izk-pill sky' }, tr(`🐟 私塘可用 ${pondN} 尾`, `🐟 Pond ${pondN}`)),
              giftN > 0 && h('span', { class: 'izk-pill mint' }, tr(`🧺 鲜鱼篮 ${giftN} 份`, `🧺 Basket ${giftN}`)),
              st.badgeTitle && h('span', { class: 'izk-pill warm' }, `🎖️ ${st.badgeTitle}`),
              rewards.length > 0 && h('span', { class: 'izk-pill mint' }, tr(`🎁 ${rewards.length} 项贺礼可领`, `🎁 ${rewards.length} gift(s)`))
            )
          )
        )
      );

      const tablesSection = h('div', { class: 'izk-tables-sec' },
        h('div', { class: 'izk-section-title' },
          h('h3', {}, tr('🪑 三桌雅座 · 一对一看客点菜', '🪑 Tonight\'s 3 Seated Tables · 1-on-1 Pairing')),
          h('span', { class: `izk-pill ${menuReady ? 'mint' : 'gold'}` },
            menuReady
              ? tr('✓ 三桌佳肴已备齐，可掌灯开席！', '✓ All 3 tables ready to serve!')
              : tr(`已备菜 ${readyCount} / 3 桌`, `Plated ${readyCount} / 3 tables`))
        ),
        h('div', { class: 'izk-course-grid' },
          COURSE_ORDER.map((courseId) => renderSeatedTable(st, courseId, ui, repaint))
        )
      );

      const footer = h('div', { class: 'izk-footer' },
        h('div', { class: 'izk-btnrow' },
          !starterFull && h('button', {
            class: 'izk-btn warm',
            type: 'button',
            id: 'izk-gift-btn',
            onclick: () => {
              initAudio();
              sfx.coin && sfx.coin();
              seedTrialStock(st);
              if (ui.toast) {
                ui.toast(tr('🧺 已免费领齐开业鲜鱼篮！可任选菜牌或点「✨ 掌柜智能配菜」。', '🧺 Free starter fish basket claimed!'));
              }
              repaint();
            }
          }, tr('🧺 免费领开业鲜鱼篮', '🧺 Free Starter Fish Basket')),
          h('button', {
            class: 'izk-btn mint',
            type: 'button',
            id: 'izk-autopair-btn',
            onclick: () => {
              initAudio();
              sfx.click && sfx.click();
              autoCurate(st, { seedIfNeeded: true, overwrite: true });
              if (ui.toast) {
                ui.toast(tr('✨ 已按三桌客人河鲜/海鲜与点名喜好智能配齐绝配席单！', '✨ Smart-paired optimal dishes for all 3 guests!'));
              }
              repaint();
            }
          }, tr('✨ 掌柜智能配菜', '✨ Smart Auto-Pair')),
          h('button', {
            class: 'izk-btn ghost',
            type: 'button',
            onclick: close
          }, tr('先收灯笼', 'Close'))
        ),
        h('div', { class: 'izk-btnrow' },
          h('button', {
            class: 'izk-btn primary',
            type: 'button',
            id: 'izk-serve-btn',
            disabled: !menuReady || !!viewState.servingBusy,
            onclick: async (e) => {
              if (viewState.servingBusy) return;
              initAudio();
              sfx.coin && sfx.coin();
              viewState.servingBusy = true;
              const btnEl = e.currentTarget;
              if (btnEl) btnEl.disabled = true;
              try {
                await showCuteSceneLoader({
                  id: 'izakaya-serve',
                  variant: 'cook',
                  title: tr('小锦鲤正在传菜上桌…', 'Little Koi Serving Dishes to Tables…'),
                  subtitle: tr('三道热肴出锅 · 正在呈递三桌雅座品鉴', 'Delivering 3 hot courses to tonight\'s guests'),
                  kicker: 'SERVING BANQUET',
                  minMs: 350
                });
                const res = serviceNight(st);
                if (!res.ok) {
                  ui.toast && ui.toast(res.error, { tone: 'bad' });
                  repaint();
                  return;
                }
                viewState.tutorialOpen = false;
                viewState.spotlightOpen = true;
                const msg = res.result.afterLevel > res.result.beforeLevel
                  ? tr(
                      `🏮 掌灯开席大吉！入账 +${fmt(res.result.totalCoins)} 金币，晋升【${res.result.afterTitleZh}】！`,
                      `🏮 +${fmt(res.result.totalCoins)} coins earned — promoted to ${res.result.afterTitleEn}!`
                    )
                  : tr(
                      `🏮 掌灯开席圆满！入账 +${fmt(res.result.totalCoins)} 金币 · 席评 ★${res.result.overall.toFixed(1)}`,
                      `🏮 +${fmt(res.result.totalCoins)} coins earned · Rated ★${res.result.overall.toFixed(1)}`
                    );
                ui.toast && ui.toast(msg);
                ui.renderLedger && ui.renderLedger();
                ui.renderRail && ui.renderRail();
                repaint({ scrollTop: true });
              } finally {
                viewState.servingBusy = false;
              }
            }
          }, menuReady
            ? tr('🏮 掌灯开席', '🏮 Light Lanterns & Serve')
            : tr(`🏮 掌灯开席（已配 ${readyCount}/3）`, `🏮 Serve (${readyCount}/3)`))
        )
      );

      const scrollEl = h('div', { class: 'izk-scroll' },
        heroSection,
        renderSpotlightBill(st, viewState, ui, repaint),
        renderTutorialBanner(st, viewState, repaint),
        tablesSection,
        renderMilestoneDrawer(st, viewState, ui, repaint),
        renderHistoryDrawer(st, viewState, repaint)
      );

      host.innerHTML = '';
      host.append(scrollEl, footer);

      if (scrollTop) {
        requestAnimationFrame(() => {
          try {
            scrollEl.scrollTo({ top: 0, behavior: 'smooth' });
          } catch (_) {
            scrollEl.scrollTop = 0;
          }
        });
      } else if (prevScroll > 0) {
        scrollEl.scrollTop = prevScroll;
      }
    };
  }

  function open({ trial = false } = {}) {
    void trial;
    const st = ensureState();
    ensureGuests(st);
    const shortH = typeof window !== 'undefined' && window.innerHeight <= 500;
    const viewState = {
      tutorialOpen: !st.tutorialSeen && !shortH,
      spotlightOpen: false,
      rewardsOpen: false,
      historyOpen: false
    };
    ui.modal((paper, close) => {
      paper.id = 'izakaya-modal';
      paper.classList.add('izk-paper');
      const host = h('div', { class: 'izk-shell' });
      paper.append(host);
      repaintFactory(host, close, viewState)();
      void showCuteSceneLoader({
        id: 'izakaya-open',
        variant: 'cook',
        title: tr('掌灯迎客中 · 正在备齐今夜雅席…', 'Lighting Lanterns · Preparing Tonight\'s 3 Tables…'),
        subtitle: tr('江南夜色入席 · 三桌雅客正落座点菜', 'Seating evening guests by the lantern waters'),
        kicker: 'JIANGNAN NIGHT BISTRO',
        minMs: 300
      });
    }, {
      wide: true,
      onClose: () => dismissAllSceneLoaders()
    });
  }

  return {
    open,
    openTrial: () => open({ trial: true }),
    pendingRewards: () => pendingRewards(ensureState()).length
  };
}
