/* Social: player accounts, boards, other people's ponds and tables.

   Loaded as its own module from index.html; it waits for the game to boot, then attaches
   itself as game.social / ui.social. Everything goes through /api/ on the same server.
   When that is not there (static hosting, the shared zip) the game runs exactly as before:
   the chip says "offline" and the panels explain that accounts need the online server.

   The browser rolls every fish, so the server is the referee: a fish is reported when it is
   hooked (the server checks it fits its species and hands back a ticket) and redeemed when it
   is landed. Raids, protection, meals and kinship are all settled on the server; this file
   only shows them and plays them out in the world. */

import * as THREE from 'three';
import { bus, clamp } from './core_slimshi.js';
import { SPECIES, RARITY, RANKS, SPOTS } from './content_slimshi.js';
import { COOKS } from './cook_slimshi.js';
import * as P from './profile_slimshi.js';
import { isSaltwaterFish } from './aquarium_slimshi.js';
import { sign } from './props_slimshi.js';
import { sfx } from './audio_slimshi.js';
import { dexCardUrl, dishCardUrl } from './customtex_slimshi.js';
import { renderLeaderboardViz, renderPondsEcoHeader, renderPondRichnessMeter, invalidateLeaderboardVizCache } from './leaderboard_viz_slimshi.js';

const { profile, save, makeFish, exportCloudSave, applyCloudSave, resetForAccount } = P;
const zh = () => profile.settings.lang !== 'en';
const tr = (a, b) => (zh() ? a : b);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const spName = (id) => (SPECIES[id] ? (zh() ? SPECIES[id].zh : SPECIES[id].en) : id);
const kitchen = (k) => COOKS.find((x) => x.key === k);
const fmtKg = (kg) => (kg >= 10 ? kg.toFixed(1) : kg.toFixed(2));
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const SPECIES_ART_ALIASES = Object.freeze({
  shrimp: 'prawn'
});
const FALLBACK_THUMB_URL = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">
  <defs>
    <linearGradient id="bg" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0%" stop-color="#f6f1e7"/>
      <stop offset="100%" stop-color="#e7ddd0"/>
    </linearGradient>
  </defs>
  <rect width="96" height="96" rx="20" fill="url(#bg)"/>
  <g fill="none" stroke="#4f463c" stroke-linecap="round" stroke-linejoin="round">
    <path d="M22 48c12-13 34-18 50-8-7 3-10 7-11 12 1 5 4 9 11 12-16 10-38 5-50-8 7-3 10-5 14-8-4-3-7-5-14-8z" fill="#655c52" fill-opacity=".92" stroke-width="2.4"/>
    <circle cx="56" cy="44" r="2.4" fill="#f7f2eb" stroke="none"/>
    <path d="M68 34c5-5 10-7 14-7-1 5-4 9-9 12" stroke-width="2.4"/>
    <path d="M68 62c5 5 10 7 14 7-1-5-4-9-9-12" stroke-width="2.4"/>
    <path d="M20 26c7 2 12 5 16 10M16 70c9-1 15-4 20-10" opacity=".45" stroke-width="2"/>
  </g>
</svg>`).trim()}`;
const THUMB_STYLE = Object.freeze({
  display: 'block',
  width: '100%',
  height: '100%',
  objectFit: 'cover',
  borderRadius: '12px',
  background: 'rgba(246, 241, 231, 0.96)'
});

function normalizeSpeciesArtId(speciesId) {
  const raw = String(speciesId || '').trim().toLowerCase();
  return SPECIES_ART_ALIASES[raw] || raw;
}

const ago = (t) => {
  const s = Math.max(0, Date.now() / 1000 - t);
  if (s < 90) return tr('刚刚', 'just now');
  if (s < 3600) return tr(`${Math.round(s / 60)} 分钟前`, `${Math.round(s / 60)} min ago`);
  if (s < 86400) return tr(`${Math.round(s / 3600)} 小时前`, `${Math.round(s / 3600)} h ago`);
  return tr(`${Math.round(s / 86400)} 天前`, `${Math.round(s / 86400)} d ago`);
};
const wait = (s) => (s >= 3600 ? tr(`${Math.ceil(s / 3600)} 小时`, `${Math.ceil(s / 3600)} h`) : s >= 60 ? tr(`${Math.ceil(s / 60)} 分钟`, `${Math.ceil(s / 60)} min`) : tr(`${s} 秒`, `${s} s`));

/* what the server's refusals mean, in the player's language */
const ERR_ZH = {
  name: '账号名需 2–16 个字（支持中文、英文、数字、空格和 - _ ·）。',
  pin: '密码长度需为 4–64 位。',
  bad: '请输入账号和密码。',
  taken: '这个账号已经有人注册了，请换一个。',
  wrong: '账号或密码不正确。',
  slow: '操作太频繁了，请稍等片刻再试。',
  login: '先登录。',
  guarded: '这条鱼有保护，偷不走也炸不死。',
  gone: '这条鱼已经不在了。',
  new: '先自己钓上 3 条鱼，才能去别人家。',
  owner: '这家今天已经丢得够多了，放过他吧。',
  cap: '今天偷够了。',
  wait: '塘主还盯着呢，过一会儿再来。',
  full: '满了。',
  self: '这是你自己家。',
  used: '这条鱼已经处理过了。'
};
const errText = (r) => (zh() && ERR_ZH[r.code] ? ERR_ZH[r.code] : (r.msg || tr('出错了', 'Something went wrong')));

const AUTH_SESSION_KEY = 'fida_auth_session_slimshi_v2';
const USER_CACHE_KEY = 'fida_account_user_slimshi';
const NPC_STATE_KEY = 'fida_npc_neighbors_slimshi_v1';
const CRED_MASK = 'fida_courtyard_seal_v2_slimshi';
const PENDING_SYNC_KEY = 'fida_pending_sync_slimshi';
const SYNC_BACKOFF_MS = [500, 1500, 4000];
const NOTICE_POLL_MS = 12000;
const NOTICE_ALERT_KINDS = new Set(['stolen', 'blasted', 'sold', 'meal']);

function alertedNoticeKey(uid) {
  return `fida_alerted_notices_slimshi_${uid || 0}`;
}

function readAlertedNoticeIds(uid) {
  try {
    const raw = localStorage.getItem(alertedNoticeKey(uid));
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.map((x) => Number(x) || 0).filter((x) => x > 0) : []);
  } catch (_) {
    return new Set();
  }
}

function writeAlertedNoticeIds(uid, ids) {
  try {
    const arr = [...(ids || [])].map((x) => Number(x) || 0).filter((x) => x > 0).sort((a, b) => a - b);
    localStorage.setItem(alertedNoticeKey(uid), JSON.stringify(arr.slice(-160)));
  } catch (_) { /* ignore */ }
}

function normAccountKey(s) {
  return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
}

function encodeLocalCred(account, password) {
  try {
    const raw = JSON.stringify({ a: String(account || '').trim(), p: String(password || '') });
    const bytes = new TextEncoder().encode(raw);
    const mask = new TextEncoder().encode(CRED_MASK);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i] ^ mask[i % mask.length]);
    }
    return 'v2:' + btoa(bin);
  } catch (_) {
    return null;
  }
}

function decodeLocalCred(saved) {
  if (!saved || typeof saved !== 'string' || !saved.startsWith('v2:')) return null;
  try {
    const bin = atob(saved.slice(3));
    const mask = new TextEncoder().encode(CRED_MASK);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i) ^ mask[i % mask.length];
    }
    const obj = JSON.parse(new TextDecoder().decode(out));
    return obj && obj.a && obj.p ? { account: obj.a, password: obj.p } : null;
  } catch (_) {
    return null;
  }
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function readNpcState() {
  try {
    const raw = localStorage.getItem(NPC_STATE_KEY);
    const obj = raw && JSON.parse(raw);
    return obj && typeof obj === 'object' ? obj : {};
  } catch (_) { return {}; }
}
function writeNpcState(st) {
  try { localStorage.setItem(NPC_STATE_KEY, JSON.stringify(st)); } catch (_) { /* ignore */ }
}
function npcWeightKg(species, cm) {
  const sp = SPECIES[species];
  if (!sp) return 1.0;
  return Math.round((sp.a * Math.pow(cm, sp.b)) / 1000 * 100) / 100;
}

const NPC_NEIGHBORS = [
  {
    id: -101,
    waterType: 'fresh',
    zh: '老张的江南锦鲤院',
    en: "Old Zhang's Jiangnan Koi Courtyard",
    bioZh: '纯淡水曲水池养着大锦鲤、团头鲂与黄金鲫，岸边木桌刚出锅【清蒸鲈鱼】与【奶白鱼汤】可供品尝！',
    bioEn: 'Pure freshwater courtyard pond with grand koi, Wuchang bream & golden crucian; steaming dishes on the table!',
    stats: { landed: 428, species: 24 },
    baseKin: 12,
    fish: [
      { id: -10101, species: 'koi', cm: 72, q: 91, guarded: true },
      { id: -10102, species: 'goldenkoi', cm: 76, q: 93, guarded: true },
      { id: -10103, species: 'koi', cm: 56, q: 76, guarded: false },
      { id: -10104, species: 'bream', cm: 43, q: 86, guarded: false },
      { id: -10105, species: 'bream', cm: 37, q: 74, guarded: false },
      { id: -10106, species: 'crucian', cm: 34, q: 92, guarded: false },
      { id: -10107, species: 'crucian', cm: 30, q: 82, guarded: false }
    ],
    dishes: [
      { id: -1011, dishId: 'qingzheng', kitchen: 'siji', species: 'crucian', titleZh: '清蒸黄金鲫', titleEn: 'Steamed Golden Crucian', kg: 0.88, q: 90, stars: 4, ageSec: 720 },
      { id: -1012, dishId: 'yutang', kitchen: 'niuti', species: 'crucian', titleZh: '奶白鱼汤', titleEn: 'Milky Fish Soup', kg: 0.72, q: 88, stars: 4, ageSec: 480 }
    ]
  },
  {
    id: -102,
    waterType: 'fresh',
    zh: '富姐的深水巨物苑',
    en: "Lady Fu's Deep-Water Trophy Estate",
    bioZh: '纯淡水深池巡游大青鱼、桃花鳜与翘嘴巨物，镇苑大鱼挂着护鱼金罩，可挑战顺手牵羊与塘主警戒！',
    bioEn: 'Pure freshwater deep pond with giant black carp, mandarin fish & culter—some under golden shields!',
    stats: { landed: 615, species: 29 },
    baseKin: 8,
    fish: [
      { id: -10201, species: 'blackcarp', cm: 142, q: 94, guarded: true },
      { id: -10202, species: 'mandarin', cm: 52, q: 91, guarded: true },
      { id: -10203, species: 'blackcarp', cm: 108, q: 80, guarded: false },
      { id: -10204, species: 'mandarin', cm: 44, q: 79, guarded: false },
      { id: -10205, species: 'culter', cm: 86, q: 88, guarded: false },
      { id: -10206, species: 'culter', cm: 71, q: 75, guarded: false },
      { id: -10207, species: 'culter', cm: 62, q: 70, guarded: true }
    ],
    dishes: [
      { id: -1021, dishId: 'hongshao', kitchen: 'niuti', species: 'mandarin', titleZh: '徽州臭鳜鱼', titleEn: 'Braised Mandarin Fish', kg: 1.68, q: 87, stars: 4, ageSec: 1100 }
    ]
  },
  {
    id: -103,
    waterType: 'salt',
    zh: '阿杰的海水潮汐院',
    en: "Ah Jie's Saltwater Tidal Courtyard",
    bioZh: '引清澈海潮入玄武岩礁石池（纯海水潮池），专养深海真鲷、黄条鰤与肥美梭子蟹，桌上热腾腾摆着【蒜蓉蒸扇贝】！',
    bioEn: 'Pure saltwater basalt reef tidal pool with red sea bream, yellowtail & swimming crabs; Garlic Steamed Scallops on the table!',
    stats: { landed: 512, species: 27 },
    baseKin: 10,
    fish: [
      { id: -10301, species: 'yellowtail', cm: 112, q: 90, guarded: true },
      { id: -10302, species: 'seabream', cm: 66, q: 89, guarded: true },
      { id: -10303, species: 'seabream', cm: 52, q: 78, guarded: false },
      { id: -10304, species: 'yellowtail', cm: 88, q: 77, guarded: false },
      { id: -10305, species: 'crab', cm: 19, q: 86, guarded: false },
      { id: -10306, species: 'crab', cm: 17, q: 79, guarded: false }
    ],
    dishes: [
      { id: -1031, dishId: 'shanbei', kitchen: 'siji', species: 'scallop', titleZh: '蒜蓉蒸扇贝', titleEn: 'Garlic Steamed Scallops', kg: 0.86, q: 88, stars: 4, ageSec: 540 }
    ]
  }
];
let memSessionToken = null;

function readAuthSession() {
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && typeof s === 'object') {
        return {
          id: s.id || null,
          name: s.name || null,
          token: typeof s.token === 'string' && s.token ? s.token : null,
          remember: s.remember !== false,
          rememberName: typeof s.rememberName === 'string' ? s.rememberName : (s.name || ''),
          savedCred: typeof s.savedCred === 'string' && s.savedCred ? s.savedCred : null
        };
      }
    }
    // Migrate legacy v1 cache seamlessly without losing remembered username
    const legRaw = localStorage.getItem(USER_CACHE_KEY);
    const leg = legRaw && JSON.parse(legRaw);
    if (leg && leg.id && leg.name) {
      const migrated = {
        id: leg.id,
        name: leg.name,
        token: null,
        remember: true,
        rememberName: leg.name,
        savedCred: null
      };
      localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(migrated));
      return migrated;
    }
  } catch (_) { /* ignore */ }
  return { id: null, name: null, token: null, remember: true, rememberName: '', savedCred: null };
}

function writeAuthSession(patch) {
  const cur = readAuthSession();
  const next = { ...cur, ...patch };
  try {
    localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(next));
    if (next.id && next.name && next.remember !== false) {
      localStorage.setItem(USER_CACHE_KEY, JSON.stringify({ id: next.id, name: next.name }));
    } else if (!next.id) {
      localStorage.removeItem(USER_CACHE_KEY);
    }
  } catch (_) { /* ignore */ }
  return next;
}

function readCachedUser() {
  const s = readAuthSession();
  if (s.token && !memSessionToken) memSessionToken = s.token;
  return s.remember !== false && s.id && s.name ? { id: s.id, name: s.name } : null;
}

function writeCachedUser(u) {
  if (u && u.id && u.name) {
    const cur = readAuthSession();
    if (cur.remember !== false) {
      writeAuthSession({ id: u.id, name: u.name, rememberName: u.name });
    } else {
      writeAuthSession({ rememberName: u.name });
    }
  }
}

function saveSignedInSession(user, token, rawAccount, rawPassword, remember = true) {
  if (token) memSessionToken = token;
  if (user && user.id && user.name) {
    profile.cloudUid = user.id;
    profile.cloudAccount = normAccountKey(user.name);
  }
  const cur = readAuthSession();
  const cred = (rawAccount && rawPassword) ? encodeLocalCred(rawAccount, rawPassword) : cur.savedCred;
  if (remember !== false) {
    writeAuthSession({
      id: user ? user.id : cur.id,
      name: user ? user.name : cur.name,
      token: memSessionToken || cur.token || null,
      remember: true,
      rememberName: (user && user.name) || rawAccount || cur.rememberName || '',
      savedCred: cred || null
    });
  } else {
    writeAuthSession({
      id: null,
      name: null,
      token: null,
      remember: false,
      rememberName: (user && user.name) || rawAccount || cur.rememberName || '',
      savedCred: null
    });
  }
}

function signOutKeepRememberedName(prevName = '') {
  const cur = readAuthSession();
  const keepName = (prevName || cur.name || cur.rememberName || '').trim();
  memSessionToken = null;
  writeAuthSession({
    id: null,
    name: null,
    token: null,
    remember: cur.remember !== false,
    rememberName: keepName,
    savedCred: null
  });
}

function getAuthToken() {
  return memSessionToken || readAuthSession().token || null;
}

function getRememberedName() {
  const s = readAuthSession();
  return (s.rememberName || s.name || '').trim();
}

function authHeaders(extra = {}) {
  const tok = getAuthToken();
  return tok ? { ...extra, Authorization: `Bearer ${tok}` } : { ...extra };
}

function readPendingSyncQueue() {
  try {
    const raw = localStorage.getItem(PENDING_SYNC_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr.filter((x) => x && typeof x === 'object' && x.kind && x.id) : [];
  } catch (_) { return []; }
}

function writePendingSyncQueue(items) {
  try { localStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(Array.isArray(items) ? items : [])); } catch (_) { /* ignore */ }
}

function nextSyncDelay(attempt) {
  return SYNC_BACKOFF_MS[Math.min(Math.max(0, attempt || 0), SYNC_BACKOFF_MS.length - 1)];
}

function isTransientSyncError(r) {
  return !!(r && !r.ok && (
    r.status === 0 || r.status === 408 || r.status === 425 ||
    r.status === 500 || r.status === 502 || r.status === 503 || r.status === 504 ||
    r.code === 'net' || r.code === 'server'
  ));
}

export function createSocial(game, ui, engine) {
  const S = {
    online: null, user: readCachedUser(), me: null,
    raid: null,                // the real pond being visited: { owner, name, fish }
    blast: null,               // { promise, result } of a charge thrown into it
    unseen: 0, notices: [], ownerAlerts: 0,
    pond: null,                // my own pond as the server last said
    storage: null,
    live: null,
    lastLiveReportAt: 0
  };
  const stolen = new Set();        // fish taken in a raid this session, until settled
  const h = ui.h;
  const alertHost = h('div', { class: 'so-raid-alert-host', 'aria-live': 'polite' });
  (document.getElementById('ui') || document.body).append(alertHost);
  let alertedUid = 0;
  let alertedIds = new Set();
  const pendingAlertIds = new Set();
  const alertQueue = [];
  let alertTimer = 0;
  let alertEl = null;

  function ensureAlertedNoticeState() {
    const uid = (S.user && S.user.id) || 0;
    if (uid !== alertedUid) {
      alertedUid = uid;
      alertedIds = readAlertedNoticeIds(uid);
    }
    return alertedIds;
  }

  function markNoticeAlerted(id) {
    const uid = (S.user && S.user.id) || 0;
    if (!(id > 0) || !uid) return;
    const ids = ensureAlertedNoticeState();
    ids.add(id);
    writeAlertedNoticeIds(uid, ids);
  }

  function ownerAlertCount() {
    return S.notices.filter((n) => !n.seen && NOTICE_ALERT_KINDS.has(n.kind)).length;
  }

  function closeRaidAlert(immediate = false) {
    clearTimeout(alertTimer);
    alertTimer = 0;
    if (!alertEl) return;
    const el = alertEl;
    alertEl = null;
    if (immediate) {
      el.remove();
    } else {
      el.classList.add('out');
      setTimeout(() => el.remove(), 220);
    }
    if (alertQueue.length) {
      const next = alertQueue.shift();
      if (next) showRaidAlert(next);
    }
  }

  function raidAlertText(n) {
    const meta = n && n.data ? n.data : {};
    if (n.kind === 'stolen') {
      return tr(
        `${meta.by} ${ago(n.at)}偷走了你的 ${spName(meta.species)} · ${fmtKg(meta.kg || 0)} kg`,
        `${meta.by} stole your ${spName(meta.species)} ${ago(n.at)} · ${fmtKg(meta.kg || 0)} kg`
      );
    }
    if (n.kind === 'blasted') {
      const count = Array.isArray(meta.fish) ? meta.fish.length : 0;
      return tr(
        `${meta.by} ${ago(n.at)}往你的鱼塘扔了雷管，炸死了 ${count} 条鱼`,
        `${meta.by} blasted your pond ${ago(n.at)} and killed ${count} fish`
      );
    }
    return `${noticeText(n)} · ${ago(n.at)}`;
  }

  function showRaidAlert(n) {
    pendingAlertIds.delete(n.id);
    markNoticeAlerted(n.id);
    if (alertEl) { alertQueue.push(n); return; }
    const byId = Number(n && n.data && n.data.byId) || 0;
    const canCounter = !!(S.online && S.user && byId > 0 && byId !== S.user.id);
    const title = NOTICE_ALERT_KINDS.has(n.kind)
      ? tr('鱼塘警报', 'Pond Raid Alert')
      : tr('鱼塘提醒', 'Pond Notice');
    const closeBtn = h('button', { type: 'button', class: 'so-raid-alert-close', 'aria-label': tr('关闭', 'Close'), onclick: () => closeRaidAlert(false) }, '×');
    const actions = h('div', { class: 'so-raid-alert-actions' },
      h('button', {
        type: 'button',
        class: 'btn seal',
        onclick: () => { closeRaidAlert(true); S.openTank(null); }
      }, tr('回院子查看', 'View My Pond')),
      canCounter ? h('button', {
        type: 'button',
        class: 'btn jade',
        onclick: () => { closeRaidAlert(true); S.openTank(byId); }
      }, tr('去他家反击', 'Counter-Raid')) : null);
    alertEl = h('div', { class: `paper so-raid-alert k-${n.kind}` },
      closeBtn,
      h('div', { class: 'so-raid-alert-icon', 'aria-hidden': 'true' }, '🚨'),
      h('div', { class: 'so-raid-alert-copy' },
        h('div', { class: 'so-raid-alert-title' }, title),
        h('div', { class: 'so-raid-alert-body' }, raidAlertText(n)),
        h('div', { class: 'so-raid-alert-meta' }, tr('即时到账，离线重登也不漏报', 'Delivered instantly and preserved across relogs'))),
      actions);
    alertHost.append(alertEl);
    sfx.wrong && sfx.wrong();
    setTimeout(() => { if (alertEl) sfx.tick && sfx.tick(); }, 110);
    alertTimer = setTimeout(() => closeRaidAlert(false), 7000);
  }

  function queueRaidAlerts(notices) {
    const alerted = ensureAlertedNoticeState();
    const fresh = (notices || [])
      .filter((n) => n && !n.seen && NOTICE_ALERT_KINDS.has(n.kind) && !alerted.has(n.id) && !pendingAlertIds.has(n.id))
      .sort((a, b) => a.id - b.id);
    for (const n of fresh) {
      pendingAlertIds.add(n.id);
      if (!alertEl) showRaidAlert(n);
      else alertQueue.push(n);
    }
  }

  S.ownerAlertCount = () => ownerAlertCount();

  /* Fish cards are pre-rendered assets so opening slips and tank panels never blocks on readPixels. */
  const art = new Map();
  const dishArt = new Map();
  function thumbFallback() {
    return FALLBACK_THUMB_URL;
  }
  function makeThumbImg(src, alt = '') {
    return h('img', {
      class: 'so-thumb',
      alt,
      src: src || thumbFallback(),
      style: { ...THUMB_STYLE },
      onerror: (e) => {
        const img = e && e.currentTarget;
        if (!img || img.dataset.thumbFallback === '1') return;
        img.dataset.thumbFallback = '1';
        img.onerror = null;
        img.src = thumbFallback();
      }
    });
  }
  function fishArt(speciesId) {
    const artId = normalizeSpeciesArtId(speciesId);
    if (!artId) return thumbFallback();
    if (art.has(artId)) return art.get(artId);
    let url = thumbFallback();
    try {
      const next = dexCardUrl(artId);
      if (next) url = next;
    } catch (_) {}
    art.set(artId, url);
    return url;
  }
  function mealArt(dishId, speciesId) {
    const artId = normalizeSpeciesArtId(speciesId);
    const key = `${dishId || ''}|${artId}`;
    if (dishArt.has(key)) return dishArt.get(key);
    let url = fishArt(artId);
    if (dishId) {
      try {
        const next = dishCardUrl(dishId);
        if (next) url = next;
      } catch (_) {}
    }
    dishArt.set(key, url);
    return url;
  }

  /* ---------- the wire & self-healing session recovery ---------- */

  function buildRestorePayload(account, password) {
    const savePayload = (!P.isDev && exportCloudSave) ? exportCloudSave() : null;
    if (savePayload) savePayload.cloudAccount = normAccountKey(account);
    const pond = [];
    const aqBest = new Map();
    const aqList = Array.isArray(profile.aquarium) ? profile.aquarium : [];
    for (let idx = 0; idx < aqList.length; idx++) {
      const c = aqList[idx];
      if (!c || c.kind !== 'fish' || !SPECIES[c.id]) continue;
      const cm = Number(c.lengthCm) || 0;
      const kg = Number(c.weightKg) || 0;
      const q = Math.round(Number(c.q) || 80);
      if (cm > 0 && kg > 0) {
        pond.push({ idx, species: c.id, cm, kg, q, guarded: !!c.guarded });
        const prev = aqBest.get(c.id);
        if (!prev || kg > prev.kg) aqBest.set(c.id, { cm, kg, q });
      }
    }
    const catches = [];
    const seenSpecies = new Set();
    const dexObj = profile.dex && typeof profile.dex === 'object' ? profile.dex : {};
    for (const [spId, entry] of Object.entries(dexObj)) {
      const sp = SPECIES[spId];
      if (!sp || !entry) continue;
      const eObj = typeof entry === 'object' ? entry : {};
      const bestSub = (eObj.best && typeof eObj.best === 'object') ? eObj.best : {};
      let kg = Number(eObj.bestKg ?? eObj.maxKg ?? eObj.kg ?? eObj.weightKg ?? bestSub.weightKg ?? bestSub.kg) || 0;
      let cm = Number(eObj.bestCm ?? eObj.maxCm ?? eObj.cm ?? eObj.lengthCm ?? bestSub.lengthCm ?? bestSub.cm) || 0;
      let hasExplicitQ = (eObj.bestQ ?? eObj.maxQ ?? eObj.q ?? bestSub.q) != null;
      let q = hasExplicitQ ? Math.round(Number(eObj.bestQ ?? eObj.maxQ ?? eObj.q ?? bestSub.q)) : undefined;
      const count = Math.max(1, Math.round(Number(eObj.count ?? eObj.n ?? eObj.caught ?? eObj.landed) || 1));
      const fromAq = aqBest.get(spId);
      if (fromAq && fromAq.kg > kg) {
        kg = fromAq.kg;
        cm = fromAq.cm;
        q = fromAq.q;
      }
      if (cm > 0 && kg <= 0 && sp.a && sp.b) {
        kg = +((sp.a * Math.pow(cm, sp.b)) / 1000).toFixed(3);
      } else if (kg > 0 && cm <= 0 && sp.a && sp.b) {
        cm = +(Math.pow((kg * 1000) / sp.a, 1 / sp.b)).toFixed(1);
      }
      seenSpecies.add(spId);
      catches.push({ species: spId, cm: cm > 0 ? cm : undefined, kg: kg > 0 ? kg : undefined, q, count });
    }
    for (const [spId, best] of aqBest.entries()) {
      if (!seenSpecies.has(spId)) {
        catches.push({ species: spId, cm: best.cm, kg: best.kg, q: best.q, count: 1 });
      }
    }
    return {
      account,
      name: account,
      password,
      pin: password,
      save: savePayload,
      pond,
      catches
    };
  }

  let restoreInFlight = null;
  async function attemptSessionRestore() {
    if (restoreInFlight) return restoreInFlight;
    restoreInFlight = (async () => {
      const sess = readAuthSession();
      const cred = decodeLocalCred(sess.savedCred);
      if (!cred || !cred.account || !cred.password) return { ok: false, code: 'nocred' };
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 12000);
      try {
        const r = await fetch('./api/session_restore', {
          method: 'POST',
          credentials: 'same-origin',
          signal: ctl.signal,
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(buildRestorePayload(cred.account, cred.password))
        });
        clearTimeout(timer);
        const data = await r.json().catch(() => null);
        if (r.ok && data && data.user) {
          const u = data.user;
          S.online = true;
          S.user = u;
          saveSignedInSession(u, data.token || getAuthToken(), cred.account, cred.password, sess.remember !== false);
          if (data.restored) {
            const aqList = Array.isArray(profile.aquarium) ? profile.aquarium : [];
            for (const c of aqList) {
              if (c && c.kind === 'fish') {
                delete c.pondId;
                delete c.serverCatch;
              }
            }
            for (const pm of (data.pondMap || [])) {
              const target = pm && pm.idx != null ? aqList[pm.idx] : null;
              if (target && target.kind === 'fish') {
                target.pondId = pm.pondId;
                target.serverCatch = pm.catchId;
                target.guarded = !!pm.guarded;
              }
            }
            goneOnServer.clear();
            localIds = new Set(aqList.filter((c) => c && c.pondId > 0).map((c) => c.pondId));
            profile.cloudUid = u.id;
            profile.cloudAccount = normAccountKey(u.name);
            save();
          }
          paintChip();
          renderTitleAuth();
          scheduleSyncDrain(120);
          return { ok: true, restored: !!data.restored, renewed: !!data.renewed, user: u };
        }
        if (r.status === 401 && data && (data.error === 'wrong' || data.error === 'wrong_password')) {
          S.user = null;
          S.me = null;
          signOutKeepRememberedName(cred.account);
          paintChip();
          renderTitleAuth();
          return { ok: false, code: data.error || 'wrong_password', msg: data.msg };
        }
        return { ok: false, code: (data && data.error) || 'net' };
      } catch (_) {
        return { ok: false, code: 'net' };
      } finally {
        clearTimeout(timer);
        restoreInFlight = null;
      }
    })();
    return restoreInFlight;
  }

  async function api(name, body = {}, { timeout = 9000, _retried = false } = {}) {
    if (S.online === false) return { ok: false, status: 0, code: 'offline', msg: 'offline' };
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const r = await fetch(`./api/${name}`, {
        method: 'POST', credentials: 'same-origin', signal: ctl.signal,
        headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body)
      });
      clearTimeout(timer);
      // a body that cannot be read (cut off, aborted) is a failure, never an empty success
      const data = await r.json().catch(() => null);
      if (!data) return { ok: false, status: r.status, code: 'net', msg: tr('服务器的回答没收全', 'The reply from the server was cut off') };
      if (r.ok && typeof data.token === 'string' && data.token) {
        memSessionToken = data.token;
        if (readAuthSession().remember !== false) writeAuthSession({ token: data.token });
      }
      if (r.status === 401 && !['login', 'register', 'session_restore', 'logout'].includes(name)) {
        if (!_retried && readAuthSession().savedCred) {
          const healed = await attemptSessionRestore();
          if (healed.ok) return api(name, body, { timeout, _retried: true });
        }
        if (!readAuthSession().savedCred) {
          S.user = null; S.me = null; paintChip(); renderTitleAuth();
        }
      }
      return r.ok ? { ok: true, status: r.status, data } : { ok: false, status: r.status, code: data.error, msg: data.msg };
    } catch (_) {
      return { ok: false, status: 0, code: 'net', msg: tr('连不上服务器', 'Cannot reach the server') };
    } finally { clearTimeout(timer); }
  }

  function currentPresencePayload(extraReport = null) {
    const spot = game && game.spotDef && game.spotDef.id && game.modeId !== 'raid' ? game.spotDef.id : null;
    const mode = game && game.modeId && game.modeId !== 'raid' ? game.modeId : null;
    if (!spot && !mode && !extraReport) return null;
    const out = {};
    if (spot) out.spot = spot;
    if (mode) out.mode = mode;
    if (extraReport && typeof extraReport === 'object') out.report = extraReport;
    return out;
  }

  function withPresence(body = {}, extraReport = null) {
    const presence = currentPresencePayload(extraReport);
    if (!presence) return body;
    const next = { ...(body || {}) };
    next.presence = { ...(next.presence && typeof next.presence === 'object' ? next.presence : {}), ...presence };
    return next;
  }

  function liveLine(a) {
    if (!a || !a.name) return '';
    const mode = a.mode || tr('静候', 'waiting');
    const report = a.report && a.report.species && a.report.kg != null
      ? tr(` · 刚上 ${fmtKg(a.report.kg)} kg ${spName(a.report.species)}`, ` · just landed ${fmtKg(a.report.kg)} kg ${spName(a.report.species)}`)
      : '';
    return `${a.name} · ${mode}${report}`;
  }

  function applyLiveState(live) {
    S.live = live || null;
    if (!live || !live.recent || !S.user) return;
    const rep = live.recent;
    const here = currentPresencePayload();
    if (!here || !here.spot || live.spot !== here.spot) return;
    if (!(rep.reportAt > (S.lastLiveReportAt || 0))) return;
    S.lastLiveReportAt = rep.reportAt;
    if (rep.userId === S.user.id || rep.kg == null || rep.kg < 3 || !rep.species || !rep.name) return;
    ui.toast(tr(
      `同场钓友「${rep.name}」刚在身旁钓起 ${fmtKg(rep.kg)} kg ${spName(rep.species)}`,
      `${rep.name} nearby just landed ${fmtKg(rep.kg)} kg ${spName(rep.species)}`
    ));
  }

  let syncDrainTimer = 0, syncDraining = false;
  const pendingSyncWaiters = new Map();

  function hasPendingSync(kind = null) {
    const q = readPendingSyncQueue();
    return kind ? q.some((x) => x.kind === kind) : q.length > 0;
  }

  function rememberQueuedResult(item, result) {
    const waiter = pendingSyncWaiters.get(item.id);
    if (waiter) {
      pendingSyncWaiters.delete(item.id);
      waiter.resolve(result);
    }
  }

  function queueSync(kind, body, { coalesce = '', waitForReplay = true } = {}) {
    const id = `${Date.now().toString(36)}_${Math.random().toString(16).slice(2, 10)}`;
    let q = readPendingSyncQueue();
    if (coalesce) q = q.filter((x) => !(x.kind === kind && x.coalesce === coalesce));
    const item = { id, kind, body, coalesce, attempt: 0, nextAt: Date.now() + nextSyncDelay(0), createdAt: Date.now() };
    q.push(item);
    writePendingSyncQueue(q);
    scheduleSyncDrain(nextSyncDelay(0));
    if (!waitForReplay) return Promise.resolve({ ok: false, queued: true, status: 0, code: 'queued' });
    return new Promise((resolve) => {
      pendingSyncWaiters.set(id, { resolve });
    });
  }

  function scheduleSyncDrain(delay = 0) {
    clearTimeout(syncDrainTimer);
    syncDrainTimer = setTimeout(() => { drainPendingSync(); }, Math.max(0, delay));
  }

  async function drainPendingSync() {
    if (syncDraining || !S.user || P.isDev) return;
    syncDraining = true;
    clearTimeout(syncDrainTimer);
    try {
      while (true) {
        const q = readPendingSyncQueue();
        if (!q.length) break;
        const nowMs = Date.now();
        const nextItem = q.slice().sort((a, b) => (a.nextAt || 0) - (b.nextAt || 0))[0];
        if (!nextItem) break;
        if ((nextItem.nextAt || 0) > nowMs) {
          scheduleSyncDrain((nextItem.nextAt || 0) - nowMs);
          break;
        }
        const r = await api(nextItem.kind, nextItem.body, { timeout: nextItem.kind === 'save_push' ? 12000 : 9000 });
        if (r.ok) {
          writePendingSyncQueue(q.filter((x) => x.id !== nextItem.id));
          if (nextItem.kind === 'save_push') {
            profile.cloudUid = S.user.id;
            profile.cloudAccount = normAccountKey(S.user.name);
            profile.saveRev = Number(r.data.rev || (r.data.save && r.data.save.saveRev) || profile.saveRev || 0);
            profile.savedAt = Number(r.data.savedAt || (r.data.save && r.data.save.savedAt) || profile.savedAt || 0);
            S.lastCloudSaveAt = r.data.updated || r.data.savedAt || (Date.now() / 1000);
          }
          if (r.data && r.data.live) applyLiveState(r.data.live);
          rememberQueuedResult(nextItem, { ok: true, queued: true, status: r.status, data: r.data });
          continue;
        }
        if (isTransientSyncError(r)) {
          const delay = nextSyncDelay((nextItem.attempt || 0) + 1);
          nextItem.attempt = (nextItem.attempt || 0) + 1;
          nextItem.nextAt = Date.now() + delay;
          writePendingSyncQueue(q.map((x) => (x.id === nextItem.id ? nextItem : x)));
          scheduleSyncDrain(delay);
          break;
        }
        writePendingSyncQueue(q.filter((x) => x.id !== nextItem.id));
        rememberQueuedResult(nextItem, { ...r, queued: false });
      }
    } finally {
      syncDraining = false;
    }
  }

  async function sendReliable(kind, body, opts = {}) {
    const payload = withPresence(body, opts.report || null);
    const r = await api(kind, payload, { timeout: opts.timeout || (kind === 'save_push' ? 12000 : 9000) });
    if (r.ok) {
      if (r.data && r.data.live) applyLiveState(r.data.live);
      return { ok: true, queued: false, status: r.status, data: r.data };
    }
    if (!isTransientSyncError(r)) return { ...r, queued: false };
    return queueSync(kind, payload, { coalesce: opts.coalesce || '', waitForReplay: opts.waitForReplay !== false });
  }

  // Boot can stall the main thread for seconds (shader compiles), so the timeout is generous and an
  // offline verdict is retried with backoff: a server that comes up later is still found.
  let retryIn = 5000, retryTimer = 0;
  async function ping() {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 8000);
    let answered = false;
    try {
      const r = await fetch('./api/ping', {
        signal: ctl.signal,
        cache: 'no-store',
        credentials: 'same-origin',
        headers: authHeaders()
      });
      answered = true;            // a static host that says 404 will not grow an API: no retries
      const d = r.ok ? await r.json().catch(() => null) : null;
      S.online = !!(d && d.ok);
      if (S.online) {
        S.storage = d.storage || S.storage;
        scheduleSyncDrain(120);
        if (d.user) {
          S.user = d.user;
          writeCachedUser(S.user);
        } else {
          // Never wipe remembered account on transient 401 / container cold start!
          const sess = readAuthSession();
          if (sess.savedCred) {
            const healed = await attemptSessionRestore();
            if (!healed.ok && (healed.code === 'wrong' || healed.code === 'wrong_password')) S.user = null;
          } else {
            S.user = null;
          }
        }
      }
    } catch (_) { S.online = false; } finally { clearTimeout(timer); }
    clearTimeout(retryTimer);
    if (!S.online && !answered && !document.hidden) {
      retryTimer = setTimeout(async () => {
        if (await ping() && S.user) { await syncAccountSave('boot'); await refreshMe(); await pollNotices(false); syncPond(); }
        paintChip();
        renderTitleAuth();
      }, retryIn);
      retryIn = Math.min(retryIn * 2, 120000);
    } else if (S.online) retryIn = 5000;
    return S.online;
  }

  // Shared account across Player & Developer modes: any signed-in catch syncs live to boards & pond
  const reporting = () => Boolean(S.online && S.user);

  async function refreshMe() {
    if (!S.online) return null;
    const r = await api('me', withPresence({}));
    if (r.ok) {
      S.user = r.data.user; S.me = r.data; S.unseen = r.data.unseen;
      if (r.data.storage) S.storage = r.data.storage;
      writeCachedUser(S.user);
      if (r.data.savedAt) S.lastCloudSaveAt = r.data.savedAt;
      if (r.data.live) applyLiveState(r.data.live);
      setLuck(r.data.luck);
    } else if (r.status === 401 && !readAuthSession().savedCred) {
      S.user = null; S.me = null; setLuck(null);
    }
    paintChip();
    renderTitleAuth();
    return S.me;
  }

  /* ---------- full player save cloud sync ---------- */

  let pushTimer = 0, pushing = false;
  async function pushCloudSave(immediate = false) {
    if (!S.online || !S.user || P.isDev) return false;
    clearTimeout(pushTimer);
    const run = async () => {
      if (pushing || !S.online || !S.user || P.isDev) return false;
      const payload = exportCloudSave && exportCloudSave();
      if (!payload) return false;
      if (S.pond) pruneAquariumSnapshot(payload, S.pond);
      payload.saveRev = Math.max(Number(profile.saveRev) || 0, Number(payload.saveRev) || 0) + 1;
      payload.savedAt = Math.max(Number(profile.savedAt) || 0, Date.now() / 1000);
      payload.cloudUid = S.user.id;
      payload.cloudAccount = normAccountKey(S.user.name);
      pushing = true;
      try {
        const r = await sendReliable('save_push', { save: payload }, { coalesce: 'save_push', waitForReplay: false });
        if (r.ok || r.queued) {
          profile.cloudUid = S.user.id;
          profile.cloudAccount = normAccountKey(S.user.name);
          if (r.data) {
            profile.saveRev = Number(r.data.rev || (r.data.save && r.data.save.saveRev) || payload.saveRev);
            profile.savedAt = Number(r.data.savedAt || (r.data.save && r.data.save.savedAt) || payload.savedAt);
            S.lastCloudSaveAt = r.data.updated || r.data.savedAt || (Date.now() / 1000);
          }
          return true;
        }
      } finally {
        pushing = false;
      }
      return false;
    };
    if (immediate) return run();
    pushTimer = setTimeout(run, 1800);
    return true;
  }

  async function syncAccountSave(authMode = 'boot') {
    if (!S.online || !S.user || P.isDev) return;
    const uid = S.user.id;
    const curAcct = normAccountKey(S.user.name);
    const pulled = await api('save_pull');
    if (!pulled.ok) return;
    const pondSnap = await api('pond');
    const serverPond = pondSnap.ok ? pondSnap.data : null;
    if (serverPond) {
      S.pond = serverPond;
      if (pruneAquariumSnapshot(profile, serverPond)) save();
    }
    const cloudSave = pulled.data && pulled.data.save;
    const cloudAt = (pulled.data && pulled.data.updated) || 0;
    const cloudRev = Number((cloudSave && cloudSave.saveRev) || (pulled.data && pulled.data.rev) || 0);
    const localOwner = profile.cloudUid || null;
    const localAcct = normAccountKey(profile.cloudAccount || (cloudSave && cloudSave.cloudAccount) || '');
    const localAt = profile.updatedAt || 0;
    const localRev = Number(profile.saveRev || 0);
    const isSameOwner = (localOwner === uid) || (localAcct && localAcct === curAcct);
    const localAhead = isSameOwner && (hasPendingSync() || localRev > cloudRev || localAt > cloudAt + 3);

    if (cloudSave) {
      if (serverPond) pruneAquariumSnapshot(cloudSave, serverPond);
      // Same user on same browser with strictly newer local edits -> push local up; otherwise restore cloud save
      if (localAhead && authMode === 'boot') {
        profile.cloudUid = uid;
        profile.cloudAccount = curAcct;
        await pushCloudSave(true);
      } else {
        applyCloudSave(cloudSave, uid);
        if (serverPond) pruneAquariumSnapshot(profile, serverPond);
        profile.cloudAccount = curAcct;
        profile.saveRev = Number(cloudSave.saveRev || cloudRev || profile.saveRev || 0);
        profile.savedAt = Number(cloudSave.savedAt || cloudAt || profile.savedAt || 0);
        S.lastCloudSaveAt = cloudAt;
        if (authMode === 'login') ui.toast(tr(`欢迎回来，${S.user.name}！已恢复云端存档`, `Welcome back, ${S.user.name}! Cloud save restored`));
      }
    } else {
      // Brand new cloud save slot: ONLY reset if genuinely switching to a DIFFERENT account name!
      const switchedToDifferentAccount = localOwner && localOwner !== uid && (!localAcct || localAcct !== curAcct);
      if (switchedToDifferentAccount) resetForAccount(uid);
      profile.cloudUid = uid;
      profile.cloudAccount = curAcct;
      await pushCloudSave(true);
      if (authMode === 'register') ui.toast(tr('账号已创建，当前进度已自动存入云端', 'Account created & progress saved to cloud'));
    }
    if (serverPond) emitPondChanged();
  }

  bus.on('profile-saved', () => {
    if (S.online && S.user && !P.isDev) pushCloudSave(false);
    if (reporting()) syncKept();
  });
  bus.on('play-mode-changed', async (devNow) => {
    if (!devNow && S.online && S.user) await syncAccountSave('boot');
    if (S.online && S.user) syncPond();
    paintChip();
    renderTitleAuth();
  });

  function beaconSaveOnExit() {
    if (!S.online || !S.user || P.isDev || !exportCloudSave) return;
    const payload = exportCloudSave();
    if (!payload) return;
    if (S.pond) pruneAquariumSnapshot(payload, S.pond);
    payload.saveRev = Math.max(Number(profile.saveRev) || 0, Number(payload.saveRev) || 0) + 1;
    payload.savedAt = Math.max(Number(profile.savedAt) || 0, Date.now() / 1000);
    payload.cloudUid = S.user.id;
    payload.cloudAccount = normAccountKey(S.user.name);
    const body = withPresence({ save: payload });
    const q = readPendingSyncQueue().filter((x) => !(x.kind === 'save_push' && x.coalesce === 'save_push'));
    q.push({ id: `exit_${Date.now().toString(36)}`, kind: 'save_push', body, coalesce: 'save_push', attempt: 0, nextAt: Date.now() + nextSyncDelay(0), createdAt: Date.now() });
    writePendingSyncQueue(q);
    try {
      fetch('./api/save_push', {
        method: 'POST', credentials: 'same-origin', keepalive: true,
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(body)
      }).catch(() => {});
    } catch (_) { /* ignore unload abort */ }
  }
  addEventListener('pagehide', beaconSaveOnExit);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') beaconSaveOnExit(); });

  /* kinship's bonus goes where the bite roll reads it (profile.luck, when that exists) */
  function bestNpcLuck() {
    const all = readNpcState();
    let bestKin = 0, bestDef = null;
    for (const npc of NPC_NEIGHBORS) {
      const rec = all[String(npc.id)];
      if (rec && rec.kinship > bestKin) {
        bestKin = rec.kinship;
        bestDef = npc;
      }
    }
    if (!bestDef || bestKin <= 0) return null;
    return {
      kinship: bestKin,
      bonus: Math.min(0.06, +(bestKin * 0.0006).toFixed(4)),
      friend: zh() ? bestDef.zh : bestDef.en
    };
  }
  function setLuck(l) {
    const eff = (l && l.bonus > 0) ? l : bestNpcLuck();
    if (P.luck) { P.luck.bonus = eff ? eff.bonus : 0; P.luck.friend = eff ? eff.friend : null; }
  }
  setLuck(null);

  function buildNpcPondData(npcId) {
    const def = NPC_NEIGHBORS.find((n) => n.id === Number(npcId));
    if (!def) return null;
    const day = todayKey();
    const all = readNpcState();
    const rec = all[String(def.id)] || {};
    const stolenSet = new Set(rec.stolenDay === day && Array.isArray(rec.stolenIds) ? rec.stolenIds : []);
    const nowSec = Math.floor(Date.now() / 1000);
    const wantSalt = (def.waterType || 'fresh') === 'salt';
    const fish = def.fish
      .filter((f) => SPECIES[f.species] && isSaltwaterFish(f.species) === wantSalt && !stolenSet.has(f.id))
      .map((f) => ({
        id: f.id,
        species: f.species,
        cm: f.cm,
        kg: npcWeightKg(f.species, f.cm),
        q: f.q,
        guarded: !!f.guarded
      }));
    const guardedCount = fish.filter((f) => f.guarded).length;
    const kinship = rec.kinship != null ? rec.kinship : def.baseKin;
    const bonus = Math.min(0.06, +(kinship * 0.0006).toFixed(4));
    const tastedToday = rec.tastedDay === day;
    const stealsToday = stolenSet.size;
    return {
      mine: false,
      npc: true,
      waterType: def.waterType || 'fresh',
      owner: { id: def.id, name: zh() ? def.zh : def.en },
      bio: zh() ? def.bioZh : def.bioEn,
      fish,
      guarded: guardedCount,
      slots: Math.max(2, guardedCount),
      stats: def.stats,
      kinship,
      bonus,
      tastedToday,
      mealsHere: tastedToday ? 1 : 0,
      dishes: def.dishes.map((x) => ({
        id: x.id,
        dishId: x.dishId,
        kitchen: x.kitchen,
        species: x.species,
        titleZh: x.titleZh,
        titleEn: x.titleEn,
        kg: x.kg,
        q: x.q,
        stars: x.stars,
        at: nowSec - (x.ageSec || 600)
      })),
      raid: {
        needCatches: 0,
        ownerLossesLeft: Math.max(0, 3 - stealsToday),
        stealsLeft: Math.max(0, 2 - stealsToday),
        stealWait: 0,
        blastWait: 0
      }
    };
  }

  function markNpcStolen(npcId, fishId) {
    const day = todayKey();
    const all = readNpcState();
    const key = String(npcId);
    const rec = all[key] || {};
    const ids = rec.stolenDay === day && Array.isArray(rec.stolenIds) ? [...rec.stolenIds] : [];
    if (!ids.includes(fishId)) ids.push(fishId);
    all[key] = { ...rec, stolenDay: day, stolenIds: ids };
    writeNpcState(all);
  }

  function recordNpcTasting(npcId) {
    const def = NPC_NEIGHBORS.find((n) => n.id === Number(npcId));
    const day = todayKey();
    const all = readNpcState();
    const key = String(npcId);
    const rec = all[key] || {};
    const prevKin = rec.kinship != null ? rec.kinship : (def ? def.baseKin : 8);
    const kinship = Math.min(100, prevKin + 6);
    all[key] = { ...rec, kinship, tastedDay: day };
    writeNpcState(all);
    setLuck(S.me && S.me.luck);
    return { hearts: 6, kinship, bonus: Math.min(0.06, +(kinship * 0.0006).toFixed(4)) };
  }

  const EYE_OPEN = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_SHUT = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3 3l18 18M10.6 10.6a3 3 0 0 0 4.2 4.2M9.9 5.8A10.4 10.4 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a18.2 18.2 0 0 1-3.2 4.2M6.2 6.3C3.7 8.1 2 12 2 12s3.8 6.5 10 6.5c1.5 0 2.9-.3 4.2-.9"/></svg>';
  const USER_ICO = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20c1.6-3.8 4.4-5.5 7.5-5.5s5.9 1.7 7.5 5.5"/></svg>';
  const LOCK_ICO = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/></svg>';

  function makePasswordField(placeholderText, isNew = false, extraClass = '') {
    const input = h('input', {
      class: `so-in pw-in ${extraClass}`.trim(),
      type: 'password',
      maxlength: 64,
      autocomplete: isNew ? 'new-password' : 'current-password',
      placeholder: placeholderText,
      'aria-label': tr('密码', 'Password')
    });
    let shown = false;
    const toggle = h('button', {
      type: 'button',
      class: 'pw-eye',
      title: tr('显示/隐藏密码', 'Show or hide password'),
      'aria-label': tr('显示或隐藏密码', 'Toggle password visibility'),
      html: EYE_OPEN,
      onclick: (e) => {
        e.preventDefault();
        shown = !shown;
        input.type = shown ? 'text' : 'password';
        toggle.innerHTML = shown ? EYE_SHUT : EYE_OPEN;
        input.focus();
      }
    });
    const wrap = h('div', { class: 'field-wrap pw-wrap' },
      h('span', { class: 'f-ico', html: LOCK_ICO }),
      input,
      toggle);
    return { wrap, input };
  }

  let titleAuthMode = 'login';
  function renderTitleAuth() {
    const slot = document.getElementById('title-auth');
    if (!slot) return;
    // Do not wipe input text while the player is actively typing in the title login box
    const active = document.activeElement;
    if (!S.user && active && slot.contains(active) && slot.dataset.state === 'guest-online') return;

    slot.innerHTML = '';
    const lastSpotDef = SPOTS.find((s) => s.id === profile.lastSpot) || SPOTS[1];
    const lastSpotLabel = lastSpotDef ? (zh() ? lastSpotDef.zh : lastSpotDef.en) : '';
    const rankDef = RANKS[Math.min(RANKS.length - 1, Math.max(0, profile.rank || 0))];
    const rankLabel = rankDef ? (zh() ? rankDef.zh : rankDef.en) : '';

    if (S.online === false) {
      slot.dataset.state = 'offline';
      slot.append(h('div', { class: 'tp-section' },
        h('div', { class: 'tp-offline-banner' },
          h('span', {}, tr('离线单机模式 · 进度自动保存在本机浏览器', 'Offline mode · Progress saved locally')),
          h('button', { class: 'so-link', onclick: async () => { S.online = null; renderTitleAuth(); await ping(); if (S.online && S.user) await refreshMe(); renderTitleAuth(); } }, tr('重试联网', 'Reconnect'))),
        h('button', { class: 'btn seal tp-cta', onclick: () => ui.enterFromTitle && ui.enterFromTitle() },
          profile.identity ? tr(`继续垂钓 · ${lastSpotLabel}`, `Continue · ${lastSpotLabel}`) : tr('开始单机垂钓', 'Start Fishing')),
        h('div', { class: 'tp-guest-row' },
          h('button', { class: 'btn tp-guest-btn', onclick: () => { sfx.click(); S.openTank(null); } }, tr('我的庭院鱼塘', 'My Courtyard Pond')),
          h('button', { class: 'btn tp-board-btn', onclick: () => { sfx.click(); S.open('ponds'); } }, tr('邻家鱼塘串门', 'Visit Neighbors')))));
      return;
    }

    if (S.user) {
      slot.dataset.state = 'signed';
      const monogram = ([...String(S.user.name || '钓').trim()][0] || '钓').toUpperCase();
      const coinsFmt = Math.round(profile.coins || 0).toLocaleString(zh() ? 'zh-CN' : 'en-US');
      const dexCount = Object.keys(profile.dex || {}).length;
      const autoRemember = readAuthSession().remember !== false;
      slot.append(h('div', { class: 'tp-section tp-signed' },
        h('div', { class: 'tp-pass' },
          h('div', { class: 'tp-seal-avatar', 'aria-hidden': 'true' }, monogram),
          h('div', { class: 'tp-pass-meta' },
            h('div', { class: 'tp-pass-row' },
              h('b', { class: 'tp-username' }, S.user.name),
              h('span', { class: 'tp-cloud-pill' }, h('i', { class: 'dot on' }),
                autoRemember ? tr('自动登录 · 云同步在线', 'Auto Sign-in · Online') : tr('云同步在线', 'Cloud Synced'))),
            h('div', { class: 'tp-pass-sub' }, tr('下次打开默认进入此账号 · 双模式互通', 'Default auto sign-in active · Shared across modes')),
            storageBadge()),
          h('button', { class: 'btn sm tp-switch-btn', onclick: async () => {
            sfx.click();
            const prevName = S.user ? S.user.name : '';
            await pushCloudSave(true);
            await api('logout');
            signOutKeepRememberedName(prevName);
            titleAuthMode = 'login';
            S.notices = [];
            S.unseen = 0;
            S.ownerAlerts = 0;
            closeRaidAlert(true);
            S.user = null; S.me = null; setLuck(null);
            paintChip(); renderTitleAuth();
          } }, tr('切换账号', 'Switch'))),
        h('div', { class: 'tp-ministats' },
          h('div', { class: 'tp-mcell' }, h('span', {}, tr('当前段位', 'Rank')), h('b', {}, rankLabel)),
          h('div', { class: 'tp-mcell' }, h('span', {}, tr('持有金币', 'Coins')), h('b', { class: 'num' }, P.isDev ? '∞' : coinsFmt)),
          h('div', { class: 'tp-mcell' }, h('span', {}, tr('解锁图鉴', 'Fish Log')), h('b', { class: 'num' }, `${dexCount} / ${Object.keys(SPECIES).length}`))),
        h('button', { class: 'btn seal tp-cta', onclick: () => ui.enterFromTitle && ui.enterFromTitle() },
          profile.identity
            ? h('span', { class: 'tp-cta-in' }, h('b', {}, tr('继续垂钓', 'Continue Fishing')), h('small', {}, `${lastSpotLabel}`))
            : h('span', { class: 'tp-cta-in' }, h('b', {}, tr('进入钓场', 'Enter Waters')))),
        h('div', { class: 'tp-subacts' },
          h('button', { class: 'btn tp-subbtn', onclick: () => { sfx.click(); S.open('me'); } }, tr('个人档案', 'Profile')),
          h('button', { class: 'btn tp-subbtn', onclick: () => { sfx.click(); S.open('boards'); } }, tr('全服鱼王榜', 'Leaderboards')),
          h('button', { class: 'btn tp-subbtn', onclick: () => { sfx.click(); S.open('ponds'); } }, tr('好友鱼塘', 'Visit Ponds')))));
      return;
    }

    // Online (or connecting) and not signed in yet: show sleek vertical Account + Password Portal
    slot.dataset.state = S.online === null ? 'connecting' : 'guest-online';

    const rememberedName = getRememberedName();
    const nameIn = h('input', {
      class: 'so-in ta-in', type: 'text', maxlength: 16, autocomplete: 'username',
      value: titleAuthMode === 'login' ? rememberedName : '',
      placeholder: tr('请输入账号（2–16位中英文或数字）', 'Account name (2–16 chars)'),
      'aria-label': tr('账号', 'Username')
    });
    const nameWrap = h('div', { class: 'field-wrap' }, h('span', { class: 'f-ico', html: USER_ICO }), nameIn);
    const { wrap: pwWrap, input: pwIn } = makePasswordField(
      titleAuthMode === 'register' ? tr('设置登录密码（至少 4 位）', 'Create password (4+ chars)') : tr('请输入密码', 'Enter password'),
      titleAuthMode === 'register',
      'ta-in'
    );
    const rememberChk = h('input', {
      type: 'checkbox',
      checked: readAuthSession().remember !== false,
      style: { accentColor: '#8b2f25', cursor: 'pointer', width: '15px', height: '15px', margin: '0' },
      onchange: () => writeAuthSession({ remember: rememberChk.checked })
    });
    const rememberRow = h('label', {
      style: { display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', opacity: '0.88', cursor: 'pointer', userSelect: 'none', margin: '2px 0' }
    }, rememberChk, h('span', {}, tr('记住账号自动登录（下次打开默认进入此账号）', 'Remember me & sign in automatically')));

    const msgEl = h('div', { class: 'so-msg ta-msg', role: 'status' });
    const submitBtn = h('button', { class: 'btn seal tp-cta' },
      titleAuthMode === 'login' ? tr('登录并进入钓场', 'Sign In & Enter Waters') : tr('注册账号并进入钓场', 'Create Account & Enter'));

    const tabLogin = h('button', { class: titleAuthMode === 'login' ? 'on' : '', onclick: () => { sfx.click(); titleAuthMode = 'login'; slot.dataset.state = ''; renderTitleAuth(); } }, tr('账号登录', 'Sign In'));
    const tabReg = h('button', { class: titleAuthMode === 'register' ? 'on' : '', onclick: () => { sfx.click(); titleAuthMode = 'register'; slot.dataset.state = ''; renderTitleAuth(); } }, tr('注册新账号', 'Register'));

    const doSubmit = async (overrideMode = null) => {
      const modeUsed = typeof overrideMode === 'string' ? overrideMode : titleAuthMode;
      msgEl.classList.remove('shake');
      msgEl.innerHTML = '';
      const enteredName = nameIn.value.trim();
      const enteredPw = pwIn.value;
      if (!enteredName || !enteredPw.trim()) {
        msgEl.textContent = tr('请填写账号和密码', 'Please enter both username and password');
        msgEl.classList.add('shake');
        (!enteredName ? nameIn : pwIn).focus();
        return;
      }
      if (S.online === null) await ping();
      if (!S.online) { msgEl.textContent = tr('服务器连接中，请稍候再试或先单机试玩', 'Connecting to server, try again or play as guest'); return; }
      submitBtn.disabled = true;
      const origLabel = submitBtn.textContent;
      submitBtn.textContent = modeUsed === 'login' ? tr('正在登录并同步档案…', 'Signing in…') : tr('正在创建云端账号…', 'Creating account…');
      const r = await api(modeUsed, { account: enteredName, name: enteredName, password: enteredPw, pin: enteredPw });
      submitBtn.disabled = false;
      submitBtn.textContent = origLabel;
      if (!r.ok) {
        msgEl.textContent = errText(r);
        if (modeUsed === 'register' && r.code === 'taken') {
          msgEl.append(' ', h('button', {
            type: 'button',
            class: 'so-link',
            onclick: () => { titleAuthMode = 'login'; doSubmit('login'); }
          }, tr('这是我的号，直接登录 →', 'Mine? Sign in directly →')));
        } else if (modeUsed === 'login' && r.code === 'no_account') {
          msgEl.append(' ', h('button', {
            type: 'button',
            class: 'so-link',
            onclick: () => { titleAuthMode = 'register'; doSubmit('register'); }
          }, tr('新玩家？直接注册此账号 →', 'New here? Register this name →')));
        }
        msgEl.classList.add('shake');
        sfx.wrong && sfx.wrong();
        return;
      }
      pwIn.value = '';
      S.user = r.data.user;
      saveSignedInSession(S.user, r.data.token, enteredName, enteredPw, rememberChk.checked);
      sfx.coin && sfx.coin();
      await syncAccountSave(modeUsed);
      await refreshMe();
      pollNotices(false);
      syncPond();
      renderTitleAuth();
      if (ui.enterFromTitle) ui.enterFromTitle();
    };

    submitBtn.onclick = () => doSubmit();
    nameIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') pwIn.focus(); });
    pwIn.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') doSubmit(); });

    slot.append(h('div', { class: 'tp-section tp-guest' },
      h('div', { class: 'tp-auth-tabs' },
        h('div', { class: 'tp-tabseg' }, tabLogin, tabReg),
        h('span', { class: 'tp-share-tag' }, tr('双模式互通账号', 'Shared Account'))),
      h('div', { class: 'tp-form' }, nameWrap, pwWrap, rememberRow, storageBadge(), msgEl, submitBtn),
      h('div', { class: 'tp-divider' }, h('span', {}, tr('或', 'OR'))),
      h('div', { class: 'tp-guest-row' },
        h('button', { class: 'btn tp-guest-btn', onclick: () => ui.enterFromTitle && ui.enterFromTitle() },
          profile.identity ? tr(`免登录继续本机存档（${lastSpotLabel}）`, `Continue local guest save (${lastSpotLabel})`) : tr('先免登录游客试玩', 'Quick Play as Guest')),
        h('button', { class: 'btn tp-board-btn', onclick: () => { sfx.click(); S.open('ponds'); } }, tr('邻家串门', 'Visit')),
        h('button', { class: 'btn tp-board-btn', onclick: () => { sfx.click(); S.open('boards'); } }, tr('鱼王榜', 'Boards')))));
  }
  S.renderTitleAuth = renderTitleAuth;

  /* ---------- the chip in the corner ---------- */

  const chip = h('button', { id: 'so-chip', class: 'so-chip', 'aria-label': tr('好友与榜单', 'Friends and boards'), onclick: () => { sfx.click(); S.open(); } });
  (document.getElementById('hud') || document.getElementById('ui')).append(chip);
  function paintChip() {
    chip.innerHTML = '';
    const dot = h('i', { class: `dot ${S.online ? (S.user ? 'on' : 'idle') : 'off'}` });
    const label = S.online === null ? tr('连接中…', 'Connecting…')
      : !S.online ? tr('单机', 'Offline')
        : S.user ? S.user.name : tr('登录 · 榜单', 'Sign in · Boards');
    chip.append(dot, h('span', { class: 'nm' }, label));
    if (S.user && S.me && S.me.luck && S.me.luck.bonus > 0) chip.append(h('span', { class: 'luck', title: tr('亲密度加成：大鱼和稀有鱼', 'Kinship bonus: big and rare fish') }, `+${(S.me.luck.bonus * 100).toFixed(1)}%`));
    if (S.user && S.live && S.live.count > 1 && Array.isArray(S.live.others) && S.live.others.length) {
      chip.append(h('span', {
        class: 'luck',
        title: S.live.others.map(liveLine).filter(Boolean).join('\n') || tr('同场还有钓友在此作钓', 'Other anglers are fishing here too')
      }, tr(`🟢 同场共钓 · ${S.live.count} 人在钓`, `🟢 Shared Swim · ${S.live.count}`)));
    }
    if (S.unseen > 0) chip.append(h('b', { class: 'badge' }, S.unseen > 9 ? '9+' : S.unseen));
    if (typeof placeChip === 'function') requestAnimationFrame(placeChip);
  }
  /* The chip sits beside the ledger, to its left, on a wide screen. When the swim's name would
     run into it (a narrow window) it moves under the swim's chips instead. On a phone the CSS
     places it. Re-measured on resize and now and then, since the ledger's width follows the coins. */
  function placeChip() {
    const st = chip.style;
    st.left = st.right = st.top = '';
    if (innerWidth <= 860) return;
    const L = document.getElementById('ledger'), W = document.getElementById('where'), C = document.getElementById('cond');
    if (!L || !W) return;
    const l = L.getBoundingClientRect(), w = W.getBoundingClientRect();
    const cw = chip.offsetWidth, ch = chip.offsetHeight;
    if (l.width && l.left - 12 - cw > w.right + 16) {
      st.top = `${Math.round(l.top + (l.height - ch) / 2)}px`;
      st.right = `${Math.round(innerWidth - l.left + 12)}px`;
    } else {
      const c = C && !C.classList.contains('hidden') ? C.getBoundingClientRect() : null;
      st.left = `${Math.round(w.left)}px`; st.right = 'auto';
      st.top = `${Math.round(Math.max(w.bottom, c && c.height ? c.bottom : 0) + 8)}px`;
    }
  }
  addEventListener('resize', placeChip);
  setInterval(placeChip, 1500);
  paintChip();

  function storageStatus(mode = null) {
    const m = mode || S.storage || (S.me && S.me.storage) || null;
    if (!m) return null;
    if (m === 'sqlite-ephemeral') {
      return {
        tone: '#8b5a16',
        text: tr(
          '⚠️ 当前为临时内存库（Vercel Production 尚未挂载 POSTGRES_URL 环境变量，重部署会清空账号）',
          '⚠️ Temporary ephemeral store (POSTGRES_URL is not mounted in Vercel Production; redeploys will wipe accounts)'
        ),
      };
    }
    if (m === 'sqlite-local') {
      return {
        tone: '#1f7a4c',
        text: tr('🟢 本地开发数据库已连接 (SQLite)', '🟢 Local development database connected (SQLite)'),
      };
    }
    if (['neon-http', 'postgres', 'turso', 'blob-sqlite'].includes(m)) {
      return {
        tone: '#1f7a4c',
        text: tr('🟢 云端永久数据库已连接 (Neon Postgres)', '🟢 Durable cloud database connected (Neon Postgres)'),
      };
    }
    return { tone: '#5d4b2f', text: m };
  }

  function storageBadge(mode = null) {
    const info = storageStatus(mode);
    if (!info) return null;
    return h('div', {
      class: 'note',
      style: {
        marginTop: '8px',
        padding: '7px 10px',
        borderRadius: '12px',
        background: 'rgba(255,255,255,0.72)',
        border: `1px solid ${info.tone}33`,
        color: info.tone,
        fontWeight: '500'
      }
    }, info.text);
  }

  /* ---------- catches: ticket at the hook, redeemed at landing ---------- */

  bus.on('hooked', ({ c }) => {
    if (c && c.kind === 'fish' && c.stolen) { stolenHook(c); return; }
    if (!reporting() || !c || c.kind !== 'fish' || !game.spotDef || game.modeId === 'raid') return;
    // a plain copy: some modes rebuild the catch object between hook and landing
    const f = { id: c.id, cm: c.lengthCm, kg: c.weightKg, q: c.q };
    const hookAt = performance.now();
    const hook = sendReliable('hook', { species: f.id, cm: f.cm, kg: f.kg, q: f.q, spot: game.spotDef.id, mode: game.modeId })
      .then((r) => (r.ok && r.data.ticket ? { ticket: r.data.ticket, at: hookAt, f } : null));
    S.pending = { id: f.id, cm: f.cm, kg: f.kg, q: f.q, hook, lost: false };
  });

  // a fish taken from someone's pond is already on the server; nothing to report
  function stolenHook(c) { S.pending = { id: c.id, stolen: true, lost: false }; }

  bus.on('landed', (c) => {
    if (!c || c.kind !== 'fish') return;
    const p = S.pending;
    // a fish taken from someone's pond is already in mine on the server: if it is not kept
    // (sold, cooked, let go) it has to leave again; syncKept settles that once the slip closes
    if (c.stolen) { S.pending = null; if (c.pondId) stolen.add(c); return; }
    if (!p || p.stolen || p.id !== c.id) return;
    S.pending = null;
    if (!p.hook) return;
    const fight = Math.min(600, Math.round((0.38 + 0.02 * p.kg) * 1000));
    p.land = p.hook.then(async (hk) => {
      if (!hk) return null;
      const need = fight - (performance.now() - hk.at);
      if (need > 0) await sleep(Math.min(need, 600));
      let r = await sendReliable('land', {
        ticket: hk.ticket, species: hk.f.id, cm: hk.f.cm, kg: hk.f.kg, q: hk.f.q
      }, {
        report: { species: hk.f.id, kg: hk.f.kg, spot: game.spotDef && game.spotDef.id, mode: game.modeId }
      });
      for (let retry = 0; !r.ok && !r.queued && r.code === 'quick' && retry < 2; retry++) {
        await sleep(480);
        r = await sendReliable('land', {
          ticket: hk.ticket, species: hk.f.id, cm: hk.f.cm, kg: hk.f.kg, q: hk.f.q
        }, {
          report: { species: hk.f.id, kg: hk.f.kg, spot: game.spotDef && game.spotDef.id, mode: game.modeId }
        });
      }
      if (!r.ok) { if (r.status !== 401) ui.toast(tr(`这条没算进榜单：${errText(r)}`, `Not counted: ${errText(r)}`)); return null; }
      c.serverCatch = r.data.catch;
      save();
      if (r.data.newBest) {
        ui.toast(tr(
          `🏆 已实时荣登全服排行榜！刷新个人最大纪录：${spName(hk.f.id)} ${fmtKg(hk.f.kg)} kg`,
          `🏆 Live on Global Leaderboard! New personal best: ${spName(hk.f.id)} ${fmtKg(hk.f.kg)} kg`
        ));
      }
      refreshMe();
      syncKept();
      return r.data.catch;
    });
    S.lastCatch = { c, p };
  });

  // a fish that was on and then was not: it got away (a snap, a pulled hook, or walking off
  // to another swim mid-fight). 'spot-loaded' also fires when the time of day turns over, so
  // the check is whether the mode still holds the fish, not the event itself.
  const checkLost = () => setTimeout(() => {
    const p = S.pending;
    if (!p || p.stolen || p.lost) return;
    // the mode still holds the fish while it fights it and while it plays out a landing
    const m = game.mode;
    if (m && m.catch && m.catch.id === p.id && m.state !== 'ready') return;
    if (game.state === 'reveal') return;
    p.lost = true;
    S.pending = null;
    if (p.hook) p.hook.then((hk) => hk && sendReliable('lost', { ticket: hk.ticket }, { waitForReplay: false }).then(() => refreshMe()));
  }, 50);
  bus.on('result', checkLost);
  bus.on('spot-loaded', checkLost);

  /* ---------- keeping, cooking, and what happens to raided fish ---------- */

  // a kept fish goes into the pond on the server (the catch slip itself is not changed)
  async function syncKept() {
    if (!reporting()) return;
    for (const c of profile.aquarium) {
      if (c.kind !== 'fish' || !c.serverCatch || c.pondId || c._keeping) continue;
      c._keeping = true;
      const r = await api('keep', { catch: c.serverCatch });
      if (r.ok) { c.pondId = r.data.fish; save(); } else if (r.code === 'used' || r.code === 'none') c.pondId = -1;
      delete c._keeping;
    }
    // a raided fish that was not kept (sold, cooked, let go) leaves the pond as well
    if (game.state !== 'reveal' && game.state !== 'cook') {
      for (const c of [...stolen]) {
        stolen.delete(c);
        if (!profile.aquarium.includes(c)) api('release', { fish: c.pondId });
      }
    }
    // a fish let go from the aquarium panel leaves the pond on the server too
    const here = new Set(profile.aquarium.filter((c) => c.pondId > 0).map((c) => c.pondId));
    if (localIds) for (const id of localIds) if (!here.has(id) && !goneOnServer.has(id)) api('release', { fish: id });
    localIds = here;
  }
  let localIds = null;
  const goneOnServer = new Set();      // taken or blasted by someone else: nothing to release
  setInterval(syncKept, 2500);

  const localTableDishes = [];
  S.myDishes = () => ((S.pond && S.pond.dishes && S.pond.dishes.length) ? S.pond.dishes : localTableDishes);

  bus.on('cook-done', async (k, c, dishId) => {
    if (c && c.kind === 'fish') {
      localTableDishes.unshift({
        id: Date.now(),
        dishId: dishId || null,
        kitchen: k,
        species: c.id,
        kg: c.weightKg || 1.0,
        q: c.q || 75,
        stars: k === 'taomilao' ? 5 : 4,
        at: Math.floor(Date.now() / 1000)
      });
      if (localTableDishes.length > 4) localTableDishes.length = 4;
    }
    if (!reporting() || !c || c.kind !== 'fish' || c.stolen) return;
    const lc = S.lastCatch;
    const id = c.serverCatch || (lc && lc.c === c && lc.p.land && await lc.p.land);
    if (!id) return;
    const r = await api('cook', { catch: id, kitchen: k });
    if (r.ok) {
      ui.toast(tr('这道菜摆上了你家的饭桌：朋友来吃，亲密度会涨', 'On your table at home: friends who eat it grow closer'));
      syncPond();
    }
  });

  function pruneAquariumSnapshot(saveLike, pondData) {
    if (!saveLike || typeof saveLike !== 'object' || !Array.isArray(saveLike.aquarium) || !pondData || !Array.isArray(pondData.fish)) return false;
    const byId = new Map(pondData.fish.map((f) => [f.id, f]));
    let dirty = false;
    for (let i = saveLike.aquarium.length - 1; i >= 0; i--) {
      const c = saveLike.aquarium[i];
      if (!c || c.kind !== 'fish' || !(c.pondId > 0)) continue;
      const sf = byId.get(c.pondId);
      if (!sf) {
        saveLike.aquarium.splice(i, 1);
        dirty = true;
        continue;
      }
      if (Boolean(c.guarded) !== Boolean(sf.guarded)) {
        c.guarded = Boolean(sf.guarded);
        dirty = true;
      }
    }
    return dirty;
  }

  function emitPondChanged() {
    S.ownerAlerts = ownerAlertCount();
    paintChip();
    if (ui.renderRail) ui.renderRail();
    bus.emit('social-pond-changed');
  }

  /* my fish that were stolen or blasted leave my local tank too; guarded status stays synced */
  async function syncPond() {
    if (!S.user) return null;
    const r = await api('pond');
    if (!r.ok) return null;
    S.pond = r.data;
    let dirty = pruneAquariumSnapshot(profile, r.data);
    const byId = new Map(r.data.fish.map((f) => [f.id, f]));
    for (let i = profile.aquarium.length - 1; i >= 0; i--) {
      const c = profile.aquarium[i];
      if (c.pondId > 0) {
        const sf = byId.get(c.pondId);
        if (!sf && !stolen.has(c)) { goneOnServer.add(c.pondId); profile.aquarium.splice(i, 1); dirty = true; }
        else if (sf && Boolean(c.guarded) !== Boolean(sf.guarded)) { c.guarded = Boolean(sf.guarded); dirty = true; }
      }
    }
    if (dirty) {
      save();
      if (game.aq && game.view === 'aquarium') game.aq.fill(profile.aquarium);
      emitPondChanged();
    }
    return r.data;
  }

  S.toggleGuard = async (c, wantOn) => {
    if (!S.online || !S.user || !c) return true;
    if (!(c.pondId > 0) && c.serverCatch) {
      const kept = await api('keep', { catch: c.serverCatch });
      if (kept.ok) {
        c.pondId = kept.data.fish;
        save();
      } else if (kept.code !== 'used' && kept.code !== 'none') {
        ui.toast(errText(kept));
        return false;
      } else {
        await syncPond();
      }
    }
    if (!(c.pondId > 0)) {
      ui.toast(tr('这条鱼还没完成入塘同步，请稍候再试一次。', 'This fish has not finished syncing into the pond yet. Try again in a moment.'));
      return false;
    }
    const r = await api('guard', { fish: c.pondId, on: !!wantOn });
    if (!r.ok) {
      ui.toast(errText(r));
      return false;
    }
    c.guarded = !!r.data.guarded;
    save();
    emitPondChanged();
    return true;
  };

  /* ---------- notices ---------- */

  const NOTICE = {
    stolen: (d) => tr(`${d.by} 从你的鱼塘偷走了一条 ${spName(d.species)}（${fmtKg(d.kg)} kg）`, `${d.by} stole a ${spName(d.species)} (${fmtKg(d.kg)} kg) from your pond`),
    blasted: (d) => tr(`${d.by} 往你的鱼塘里扔了雷管，炸死 ${(d.fish || []).length} 条`, `${d.by} blasted your pond: ${(d.fish || []).length} dead`),
    sold: (d) => tr(`${d.by} 把炸死的 ${spName(d.species)} 卖了 ${d.coins} 金币`, `${d.by} sold your blasted ${spName(d.species)} for ${d.coins} coins`),
    meal: (d) => tr(`${d.by} 来你家吃了 ${kitchen(d.kitchen) ? kitchen(d.kitchen).zh : ''}的${spName(d.species)}，亲密度 +${d.hearts}`, `${d.by} ate your ${spName(d.species)} (${kitchen(d.kitchen) ? kitchen(d.kitchen).en : ''}): kinship +${d.hearts}`)
  };
  const noticeText = (n) => (NOTICE[n.kind] ? NOTICE[n.kind](n.data) : n.kind);

  async function pollNotices(toast = true) {
    if (!S.user || document.hidden) return;
    const r = await api('notices', withPresence({}));
    if (!r.ok) return;
    const prevIds = new Set((S.notices || []).map((n) => n.id));
    S.notices = r.data.notices;
    if (r.data.live) applyLiveState(r.data.live);
    const fresh = S.notices.filter((n) => !prevIds.has(n.id));
    queueRaidAlerts(S.notices);
    if (toast) {
      fresh
        .filter((n) => !NOTICE_ALERT_KINDS.has(n.kind))
        .slice(0, 3)
        .reverse()
        .forEach((n) => ui.toast(noticeText(n)));
    }
    if (fresh.some((n) => NOTICE_ALERT_KINDS.has(n.kind))) syncPond();
    S.unseen = S.notices.filter((n) => !n.seen).length;
    S.ownerAlerts = ownerAlertCount();
    paintChip();
    if (ui.renderRail) ui.renderRail();
  }
  setInterval(() => pollNotices(true), NOTICE_POLL_MS);

  /* ---------- the panel ---------- */

  let panelClose = null, tab = 'me', pondsRefreshTimer = 0;
  function clearPondsRefreshTimer() {
    if (!pondsRefreshTimer) return;
    clearInterval(pondsRefreshTimer);
    pondsRefreshTimer = 0;
  }
  S.open = (which = null) => {
    if (which) tab = which;
    if (panelClose) panelClose();
    panelClose = ui.modal((paper, close) => {
      paper.classList.add('so-panel');
      const body = h('div', { class: 'so-body' });
      const tabs = h('div', { class: 'so-tabs', role: 'tablist' });
      const TABS = [['me', tr('我', 'Me')], ['boards', tr('榜单', 'Boards')], ['ponds', tr('串门', 'Visit')], ['news', tr('消息', 'News')]];
      const paintTabs = () => {
        tabs.innerHTML = '';
        for (const [k, label] of TABS) {
          tabs.append(h('button', { class: `so-tab ${tab === k ? 'on' : ''}`, role: 'tab', 'aria-selected': tab === k ? 'true' : 'false',
            onclick: () => { sfx.click(); tab = k; paintTabs(); paint(); } }, label, k === 'news' && S.unseen > 0 ? h('b', { class: 'badge' }, S.unseen) : null));
        }
      };
      paper.append(h('h2', {}, tr('钓友', 'Anglers')), tabs, body);
      const paint = () => {
        clearPondsRefreshTimer();
        body.innerHTML = '';
        if (tab === 'ponds') { paintPonds(body, close); return; }
        if (!S.online) return body.append(offlineNote(() => { tab = 'ponds'; paintTabs(); paint(); }));
        if (!S.user && tab !== 'boards') return body.append(loginForm(() => { paintTabs(); paint(); }));
        ({ me: paintMe, boards: paintBoards, ponds: paintPonds, news: paintNews })[tab](body, close);
      };
      paintTabs(); paint();
    }, { wide: true, onClose: () => { clearPondsRefreshTimer(); panelClose = null; } });
  };

  function offlineNote(goPonds) {
    return h('div', { class: 'so-offline' },
      h('p', {}, tr('云账号与全服鱼王榜需要联网服务器；单机模式下照常垂钓存档，也可随时去常驻邻家钓友的江南庭院串门、品菜与偷鱼！',
        'Cloud accounts and global leaderboards need the online server; in single-player mode you can still visit resident neighbor ponds, taste banquet dishes, and raid fish!')),
      h('p', { class: 'note' }, tr('开服务器的人用这一行启动：', 'To host it with accounts, start the server with:')),
      h('code', { class: 'so-cmd' }, 'python3 tools_slimshi/serve_slimshi.py 8812 0.0.0.0 --social'),
      h('div', { class: 'so-acts' },
        goPonds && h('button', { class: 'btn jade', onclick: () => { sfx.click(); goPonds(); } }, tr('去邻家鱼塘串门', 'Visit Neighbor Ponds')),
        h('button', { class: 'btn', onclick: async () => { S.online = null; paintChip(); await ping(); if (S.online) await refreshMe(); paintChip(); S.open(); } }, tr('再试一次', 'Try again'))));
  }

  /* sign in or make an account: standard username + password with show/hide eye */
  function loginForm(done) {
    let mode = 'login';
    const rememberedName = getRememberedName();
    const name = h('input', {
      class: 'so-in', type: 'text', maxlength: 16, autocomplete: 'username',
      value: rememberedName,
      placeholder: tr('输入账号（2–16字）', 'Username (2–16 chars)'), 'aria-label': tr('账号', 'Username')
    });
    const nameWrap = h('div', { class: 'field-wrap' }, h('span', { class: 'f-ico', html: USER_ICO }), name);
    const { wrap: pwWrap, input: pw } = makePasswordField(tr('输入密码', 'Password'), false);
    const rememberChk = h('input', {
      type: 'checkbox',
      checked: readAuthSession().remember !== false,
      style: { accentColor: '#8b2f25', cursor: 'pointer', width: '15px', height: '15px', margin: '0' },
      onchange: () => writeAuthSession({ remember: rememberChk.checked })
    });
    const rememberRow = h('label', {
      style: { display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', opacity: '0.88', cursor: 'pointer', userSelect: 'none', margin: '2px 0' }
    }, rememberChk, h('span', {}, tr('记住账号自动登录（默认开启）', 'Remember me & sign in automatically')));
    const msg = h('div', { class: 'so-msg', role: 'status' });
    const go = h('button', { class: 'btn seal' });
    const flip = h('button', { class: 'so-link' });
    const paintMode = () => {
      go.textContent = mode === 'login' ? tr('登录账号', 'Sign in') : tr('注册新账号', 'Create account');
      flip.textContent = mode === 'login' ? tr('还没有账号？点此注册', 'No account yet? Register') : tr('已有账号？点此登录', 'Have an account? Sign in');
      pw.setAttribute('autocomplete', mode === 'login' ? 'current-password' : 'new-password');
      pw.placeholder = mode === 'login' ? tr('输入密码', 'Password') : tr('设置密码（至少 4 位）', 'Create password (4+ chars)');
      if (mode === 'login' && !name.value && rememberedName) name.value = rememberedName;
      msg.innerHTML = '';
    };
    flip.onclick = () => { mode = mode === 'login' ? 'register' : 'login'; paintMode(); };
    const submit = async (overrideMode = null) => {
      const modeUsed = typeof overrideMode === 'string' ? overrideMode : mode;
      msg.classList.remove('shake');
      msg.innerHTML = '';
      const enteredName = name.value.trim();
      const enteredPw = pw.value;
      if (!enteredName || !enteredPw.trim()) {
        msg.textContent = tr('请输入账号和密码', 'Please enter username and password');
        msg.classList.add('shake');
        return;
      }
      go.disabled = true; msg.textContent = tr('验证中…', 'Signing in…');
      const r = await api(modeUsed, { account: enteredName, name: enteredName, password: enteredPw, pin: enteredPw });
      go.disabled = false;
      if (!r.ok) {
        msg.textContent = errText(r);
        if (modeUsed === 'register' && r.code === 'taken') {
          msg.append(' ', h('button', {
            type: 'button', class: 'so-link',
            onclick: () => { mode = 'login'; paintMode(); submit('login'); }
          }, tr('这是我的号，直接登录 →', 'Mine? Sign in directly →')));
        } else if (modeUsed === 'login' && r.code === 'no_account') {
          msg.append(' ', h('button', {
            type: 'button', class: 'so-link',
            onclick: () => { mode = 'register'; paintMode(); submit('register'); }
          }, tr('新玩家？点此直接注册 →', 'New here? Register directly →')));
        }
        msg.classList.add('shake');
        sfx.wrong && sfx.wrong();
        return;
      }
      pw.value = '';
      S.user = r.data.user;
      saveSignedInSession(S.user, r.data.token, enteredName, enteredPw, rememberChk.checked);
      sfx.coin && sfx.coin();
      await syncAccountSave(modeUsed);
      await refreshMe(); await pollNotices(false); await syncPond();
      renderTitleAuth();
      done();
    };
    go.onclick = () => submit();
    pw.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') submit(); });
    name.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') pw.focus(); });
    paintMode();
    return h('div', { class: 'so-login' },
      h('div', { class: 'so-form' }, nameWrap, pwWrap, rememberRow, storageBadge(), h('div', { class: 'so-row' }, go, flip), msg),
      h('div', { class: 'so-why note' },
        h('b', {}, tr('账号与云存档说明', 'Account & Cloud Save')),
        h('p', {}, tr('密码仅以加盐哈希加密保存，服务器不存明文。默认自动登录上次账号；玩家模式与开发者模式共用同一账号，跨设备或重启后自动无感同步你的金币、渔具、鱼塘与鱼王榜纪录。',
          'Passwords are stored only as salted hashes. Auto sign-in remembers your account across visits and server restarts, syncing coins, gear, ponds, and leaderboard records seamlessly.'))));
  }

  async function paintMe(body, close) {
    const me = await refreshMe();
    if (!me) { body.append(loginForm(() => S.open('me'))); return; }
    const stat = (label, v, sub) => h('div', { class: 'cell so-stat' }, h('div', { class: 's' }, label), h('div', { class: 't num' }, v), sub && h('div', { class: 's' }, sub));
    const L = me.luck;
    put(body,
      h('div', { class: 'so-who' },
        h('span', { class: 'so-name', style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } },
          h('i', { class: 'dot on', style: { background: '#35d07f', boxShadow: '0 0 6px rgba(53,208,127,0.75)' } }),
          me.user.name,
          h('small', { class: 's', style: { fontWeight: 'normal' } }, tr('🟢 在线 · 自动登录已开启', '🟢 Online · Auto sign-in'))),
        h('button', { class: 'btn', onclick: async () => {
          const prevName = me.user.name;
          await pushCloudSave(true);
          await api('logout');
          signOutKeepRememberedName(prevName);
          titleAuthMode = 'login';
          S.notices = [];
          S.unseen = 0;
          S.ownerAlerts = 0;
          closeRaidAlert(true);
          S.user = null; S.me = null; setLuck(null);
          paintChip(); renderTitleAuth(); close();
          ui.toast(tr('已保存云端并退出（下次登录已预填账号名）', 'Saved to cloud & signed out'));
        } }, tr('退出 / 切换账号', 'Sign out / Switch'))),
      P.isDev && h('p', { class: 'note' }, tr('全模式实时上榜已开启：钓获的大鱼与放入鱼塘的鱼均实时同步全服鱼王榜与庭院鱼塘（测试无限金币不会覆盖你的正式养成金币档）。', 'Real-time global sync active: catches & kept pond fish sync live to global leaderboards & courtyard pond (infinite test coins never overwrite your formal cloud save).')),
      !P.isDev && h('div', { class: 'sec' }, tr('云端玩家档案', 'Cloud player save')),
      !P.isDev && h('div', { class: 'so-luck' },
        storageBadge(me.storage),
        h('p', {}, tr(
          `金币 ${profile.coins} · 已解锁 ${Object.keys(profile.spots || {}).filter((k) => profile.spots[k]).length} 个钓场 · 图鉴 ${Object.keys(profile.dex || {}).length} 种 · 水族箱 ${(profile.aquarium || []).length} 尾（${S.lastCloudSaveAt ? `上次云端记录：${ago(S.lastCloudSaveAt)}` : '自动同步已开启'}）`,
          `Coins ${profile.coins} · ${Object.keys(profile.spots || {}).filter((k) => profile.spots[k]).length} swims · ${Object.keys(profile.dex || {}).length} species in dex · ${(profile.aquarium || []).length} in tank (${S.lastCloudSaveAt ? `saved ${ago(S.lastCloudSaveAt)}` : 'auto-sync active'})`
        )),
        me.storage === 'sqlite-ephemeral' && h('p', { class: 'note' }, tr(
          '已启用冷启动自愈保护：即使部署更新后临时实例重启，打开游戏也会全自动无感恢复账号、云存档、鱼塘与鱼王榜纪录（在 Vercel Storage 连接 Neon Postgres 或 Blob 可多端永久落盘）。',
          'Self-healing account protection active: even across ephemeral serverless restarts, your account, cloud save, pond, and leaderboard records auto-restore seamlessly.'
        )),
        h('div', { class: 'row', style: { marginTop: '6px' } },
          h('button', { class: 'btn', onclick: async () => {
            const ok = await pushCloudSave(true);
            ui.toast(ok ? tr('玩家数据已同步到云端！换设备登录即可恢复', 'Player data saved to cloud!') : tr('云端保存失败，请稍后重试', 'Cloud save failed'));
            S.open('me');
          } }, tr('立即同步存档', 'Sync save now')))),
      h('div', { class: 'sec' }, tr('本周 / 全部', 'This week / all time')),
      h('div', { class: 'so-stats' },
        stat(tr('总尾数', 'Fish landed'), `${me.week.landed} / ${me.all.landed}`),
        stat(tr('单尾最大', 'Biggest fish'), me.all.best ? `${fmtKg(me.all.best)} kg` : '—', me.week.best ? tr(`本周 ${fmtKg(me.week.best)} kg`, `week ${fmtKg(me.week.best)} kg`) : null),
        stat(tr('图鉴', 'Fish log'), `${me.week.species} / ${me.all.species}`, tr('种', 'species')),
        stat(tr('跑鱼', 'Got away'), `${me.week.lost} / ${me.all.lost}`)),
      h('div', { class: 'sec' }, tr('亲密度加成', 'Kinship bonus')),
      h('div', { class: 'so-luck' },
        h('div', { class: 'so-meter' }, h('i', { style: { width: `${Math.round((L.bonus / me.rules.kin_bonus_max) * 100)}%` } })),
        h('p', {}, L.bonus > 0
          ? tr(`钓到大鱼和稀有鱼的机会 +${pct(L.bonus)}，来自你和 ${L.friend} 的亲密度（${L.kinship}）。只算最亲的一位，上限 +${pct(me.rules.kin_bonus_max)}。`,
            `Big and rare fish +${pct(L.bonus)}, from your kinship with ${L.friend} (${L.kinship}). Only your closest friend counts; the cap is +${pct(me.rules.kin_bonus_max)}.`)
          : tr(`去朋友家吃饭（他们做好的鱼）能涨亲密度。亲密度越高，钓到大鱼和稀有鱼的机会越大，最多 +${pct(me.rules.kin_bonus_max)}。`,
            `Eat at a friend's home (the fish they cooked) to grow kinship. More kinship, better odds of big and rare fish, up to +${pct(me.rules.kin_bonus_max)}.`))),
      h('div', { class: 'so-acts' },
        h('button', { class: 'btn jade', onclick: () => { close(); S.openTank(null); } }, tr('我的鱼塘', 'My pond')),
        h('button', { class: 'btn', onclick: () => { tab = 'boards'; S.open(); } }, tr('看榜单', 'Boards')),
        h('button', { class: 'btn', onclick: () => { tab = 'ponds'; S.open(); } }, tr('去串门', 'Visit someone'))));
  }

  /* ---------- boards ---------- */

  const BOARDS = [['total', '总尾数', 'Fish landed'], ['biggest', '单尾最大', 'Biggest fish'], ['species', '图鉴', 'Fish log'], ['lost', '跑鱼数', 'Got away']];
  const B = { board: 'total', scope: 'all', species: '', page: 0, showSkyline: true };
  async function paintBoards(body, close) {
    await renderLeaderboardViz({
      body,
      state: B,
      boards: BOARDS,
      api,
      ping,
      refreshMe,
      isOnline: () => Boolean(S.online),
      currentUser: () => S.user,
      errText,
      openPond: (uid) => {
        if (close) close();
        S.openTank(uid);
      },
      zh
    });
  }

  /* ---------- other people's ponds & curated NPC neighbors ---------- */

  function npcPondSummaries() {
    return NPC_NEIGHBORS.map((npc) => {
      const d = buildNpcPondData(npc.id);
      return {
        id: npc.id,
        npc: true,
        waterType: npc.waterType || 'fresh',
        name: d.owner.name,
        bio: d.bio,
        alive: d.fish.length,
        guarded: d.guarded,
        dishes: d.dishes.length,
        kin: d.kinship,
        bonus: d.bonus,
        tastedToday: d.tastedToday
      };
    });
  }

  function mergeLocalUnsyncedIntoMyPond(serverPond) {
    if (!serverPond || !serverPond.mine) return serverPond;
    const serverIds = new Set((serverPond.fish || []).map((f) => f.id));
    const extras = [];
    for (const c of (profile.aquarium || [])) {
      if (!c || c.kind !== 'fish' || !SPECIES[c.id]) continue;
      if (c.pondId > 0 && serverIds.has(c.pondId)) continue;
      if (!c.pondId) {
        extras.push({
          id: -(extras.length + 1),
          species: c.id,
          cm: c.lengthCm,
          kg: c.weightKg,
          q: c.q,
          guarded: !!c.guarded,
          localItem: c,
          stolenFrom: c.from || null
        });
      }
    }
    return extras.length ? { ...serverPond, fish: [...serverPond.fish, ...extras] } : serverPond;
  }

  function buildLocalMyPond() {
    const fish = (profile.aquarium || [])
      .filter((c) => c && c.kind === 'fish' && SPECIES[c.id])
      .map((c, idx) => ({
        id: c.pondId || (idx + 1),
        species: c.id,
        cm: c.lengthCm,
        kg: c.weightKg,
        q: c.q,
        guarded: !!c.guarded,
        stolenFrom: c.from || null
      }));
    const dexCount = Object.keys(profile.dex || {}).length;
    const slots = Math.max(1, 1 + Math.floor(dexCount / 6));
    const guarded = fish.filter((f) => f.guarded).length;
    return {
      mine: true,
      localOnly: true,
      owner: { id: 0, name: (S.user && S.user.name) || tr('我', 'Me') },
      fish,
      guarded,
      slots,
      stats: { landed: (profile.stats && profile.stats.catches) || 0, species: dexCount },
      dishes: S.myDishes()
    };
  }

  async function paintPonds(body, close) {
    let realPonds = [];
    let totalUsers = 0;
    let onlineUsers = 0;
    let serverNow = Date.now() / 1000;
    body.append(h('p', { class: 'note' }, tr('每个人钓上来放进水族馆的鱼，按保护状态与咸淡水分别住进「🏡 私家鱼塘」与「🛡️ 室内生态巨缸」。随时去全服真实钓友或邻家小院看真鱼、撒把食、尝热菜或顺手牵羊！',
      "Every angler's kept fish live in their Outdoor Private Pond or Indoor Giant Tank. Visit real online players or neighbor courtyards anytime to feed fish, taste dishes, or raid a catch!")));

    /* ---- Top Section: Global Real Registered Anglers Directory ---- */
    const refreshLiveBtn = S.online ? h('button', { class: 'btn sm' }, tr('🔄 刷新在线钓友与榜单', '🔄 Refresh Live Anglers & Boards')) : null;
    const directoryTitle = h('span', {}, tr('🌐 全服真实钓友', '🌐 Global Real Anglers'));
    const ecoWrap = h('div');
    const realDirectory = h('div');
    body.append(h('div', {
      class: 'sec so-sec-row',
      style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }
    },
      directoryTitle));
    body.append(ecoWrap, realDirectory);

    let refreshBusy = false;
    const renderRealDirectory = () => {
      directoryTitle.textContent = S.online
        ? tr(`🌐 全服真实钓友（共 ${totalUsers} 人 · 🟢 ${onlineUsers} 人在线）`, `🌐 Global Real Anglers (${totalUsers} Total · 🟢 ${onlineUsers} Online)`)
        : tr('🌐 全服真实钓友', '🌐 Global Real Anglers');
      ecoWrap.innerHTML = '';
      ecoWrap.append(renderPondsEcoHeader({
        online: Boolean(S.online),
        totalUsers,
        onlineUsers,
        realPonds,
        refreshBtn: refreshLiveBtn,
        zh
      }));
      realDirectory.innerHTML = '';
      if (!S.online) {
        realDirectory.append(h('p', { class: 'note so-npc-banner' },
          tr('当前为单机离线模式，联网后即可实时查看全服所有真实注册钓友的鱼塘与代表大鱼。', 'Currently offline—connect to the server to browse all real registered anglers and visit their live ponds.'),
          ' ',
          h('button', { class: 'so-link', onclick: async () => { S.online = null; await ping(); if (S.online && S.user) await refreshMe(); S.open('ponds'); } }, tr('重试联网', 'Reconnect'))));
        return;
      }
      if (!realPonds.length) {
        realDirectory.append(h('div', { class: 'cell', style: { marginBottom: '12px' } },
          h('div', { class: 's' }, tr('本服虚位以待，还没有玩家注册账号！立即注册成为全服第一位入驻钓友吧。', 'No registered anglers on this server yet—be the very first to claim your courtyard pond!')),
          h('div', { class: 'row', style: { marginTop: '8px' } },
            h('button', { class: 'btn seal', onclick: () => { sfx.click(); tab = 'me'; S.open('me'); } }, tr('立即注册入驻', 'Register Now')))));
        return;
      }
      const otherRealCount = realPonds.filter((p) => !p.isMe).length;
      if (otherRealCount === 0 && realPonds[0] && realPonds[0].isMe) {
        realDirectory.append(h('p', { class: 'note so-npc-banner' },
          tr('💡 当前本服仅有你 1 位真实钓友入驻！快把游戏地址发给好友注册账号，就能在此实时互看在线状态与代表大鱼、同服冲榜、去对方鱼塘串门蹭饭与偷鱼竞技！',
            '💡 You are currently the first angler on this server! Invite friends to register on the same server to see live online status, compete on boards, visit ponds, share dishes & raid fish!')));
      } else if (!S.user) {
        realDirectory.append(h('p', { class: 'note' },
          tr('免登录即可直接进真实钓友家参观鱼塘；登录自己的账号后还能品尝热菜涨亲密度或潜入偷鱼！',
            'You can preview any real player pond right away; sign in to taste banquet dishes or raid fish!')));
      }
      const realGrid = h('div', { class: 'so-ponds' });
      for (const [idx, p] of realPonds.entries()) {
        const ageSec = p.lastAt ? Math.max(0, serverNow - p.lastAt) : 999999;
        const isOnline = Boolean(p.isMe || p.online || ageSec <= 180);
        const statusText = isOnline
          ? (p.isMe || ageSec < 60
            ? tr('🟢 当前在线', '🟢 Online now')
            : tr(`🟢 当前在线（${Math.max(1, Math.floor(ageSec / 60))}分钟内活跃）`, `🟢 Online (${Math.max(1, Math.floor(ageSec / 60))}m ago)`))
          : (p.lastAt
            ? tr(`⚪ 离线（${ago(p.lastAt)}活跃）`, `⚪ Offline (${ago(p.lastAt)})`)
            : tr('⚪ 离线', '⚪ Offline'));
        const bestText = p.bestKg > 0 && p.bestSpecies
          ? tr(`🏆 代表作：${spName(p.bestSpecies)} ${fmtKg(p.bestKg)} kg`, `🏆 Best: ${spName(p.bestSpecies)} ${fmtKg(p.bestKg)} kg`)
          : tr('🏆 代表作：暂未开竿上鱼', '🏆 Best: No catches logged yet');
        realGrid.append(h('div', { class: `cell so-pond ${p.isMe ? 'me' : ''}`.trim() },
          h('div', { class: 't so-pond-head', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' } },
            h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } },
              h('i', {
                class: `dot ${isOnline ? 'on' : 'idle'}`,
                style: isOnline
                  ? { background: '#35d07f', boxShadow: '0 0 6px rgba(53,208,127,0.75)' }
                  : { background: '#9aa0a6', opacity: '0.65' }
              }),
              h('b', {}, p.name),
              p.isMe ? h('span', { class: 'so-npc-tag' }, tr('我', 'Me')) : null),
            h('small', {
              class: 's',
              style: { fontWeight: isOnline ? '600' : 'normal', color: isOnline ? '#1f7a4c' : '' }
            }, statusText)),
          h('div', { class: 's', style: { marginTop: '3px', fontWeight: '500' } }, bestText),
          h('div', { class: 's' },
            tr(`总钓获 ${p.landed || 0} 尾 · 图鉴 ${p.speciesCount || 0} 种 · 塘内 ${p.alive || 0} 尾（${p.guarded || 0} 护）`,
              `${p.landed || 0} landed · ${p.speciesCount || 0} species · ${p.alive || 0} in pond (${p.guarded || 0} guarded)`),
            p.dishes ? h('span', { class: 'so-dish-tag' }, tr(`🍲 热菜 ${p.dishes} 道`, `🍲 ${p.dishes} hot ${p.dishes > 1 ? 'dishes' : 'dish'}`)) : null),
          renderPondRichnessMeter({ pond: p, idx, zh }),
          !p.isMe ? h('div', { class: 's', style: { marginTop: '4px' } }, p.kin > 0
            ? tr(`亲密度 ${p.kin} · 大鱼加成 +${pct(p.bonus)}`, `Kinship ${p.kin} · bonus +${pct(p.bonus)}`)
            : tr('尚未结交 · 去尝桌菜可涨亲密度', 'Not acquainted yet · taste dishes for kinship')) : null,
          h('div', { class: 'row', style: { marginTop: '6px' } },
            p.isMe
              ? h('button', { class: 'btn', onclick: () => { close(); S.openTank(null); } }, tr('回自家鱼塘', 'My Pond'))
              : h('button', { class: 'btn jade', onclick: () => { close(); S.openTank(p.id); } }, tr('去他家串门', 'Visit Home')))));
      }
      realDirectory.append(realGrid);
    };

    const loadRealDirectory = async ({ resync = false, toast = false } = {}) => {
      if (refreshBusy) return false;
      refreshBusy = true;
      try {
        if (resync) {
          invalidateLeaderboardVizCache();
          await ping();
          if (S.online && S.user) {
            await refreshMe();
            await syncPond();
          }
        }
        realPonds = [];
        totalUsers = 0;
        onlineUsers = 0;
        serverNow = Date.now() / 1000;
        if (S.online) {
          const r = await api('ponds', { includeSelf: true });
          if (r.ok && Array.isArray(r.data.ponds)) {
            realPonds = r.data.ponds;
            totalUsers = r.data.totalUsers != null ? r.data.totalUsers : realPonds.length;
            onlineUsers = r.data.onlineUsers != null ? r.data.onlineUsers : realPonds.filter((x) => x.online || x.isMe).length;
            if (r.data.serverTime) serverNow = r.data.serverTime;
          }
        }
        renderRealDirectory();
        if (toast) ui.toast(tr('已同步最新全服在线钓友与鱼王数据', 'Live anglers & leaderboard data refreshed'));
        return true;
      } finally {
        refreshBusy = false;
      }
    };

    if (refreshLiveBtn) {
      refreshLiveBtn.onclick = async () => {
        sfx.click();
        refreshLiveBtn.disabled = true;
        refreshLiveBtn.textContent = tr('🔄 刷新中…', '🔄 Refreshing…');
        try {
          await loadRealDirectory({ resync: true, toast: true });
        } finally {
          refreshLiveBtn.disabled = false;
          refreshLiveBtn.textContent = tr('🔄 刷新在线钓友与榜单', '🔄 Refresh Live Anglers & Boards');
        }
      };
    }

    await loadRealDirectory();
    clearPondsRefreshTimer();
    if (S.online) {
      pondsRefreshTimer = setInterval(async () => {
        if (!panelClose || tab !== 'ponds' || document.hidden) return;
        await loadRealDirectory();
      }, 12000);
    }

    /* ---- Bottom Section: Curated Resident Neighbor Courtyards (Strict Fresh vs Salt) ---- */
    body.append(h('div', { class: 'sec so-sec-row', style: { marginTop: '16px' } },
      h('span', {}, tr('🏡 常驻邻家小院', '🏡 Resident Neighbor Courtyards')),
      h('small', { class: 'so-focus-hint' }, tr('淡海分院 · 每日免费品菜', 'Pure Fresh & Salt Yards'))));
    const npcGrid = h('div', { class: 'so-ponds' });
    for (const p of npcPondSummaries()) {
      const isSaltNpc = p.waterType === 'salt';
      npcGrid.append(h('div', { class: 'cell so-pond npc' },
        h('div', { class: 't so-pond-head', style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' } },
          h('span', {}, p.name),
          h('span', { class: 'so-npc-tag' }, isSaltNpc ? tr('🌊 纯海水潮池', '🌊 Saltwater Pool') : tr('🌿 纯淡水小院', '🌿 Freshwater Pond'))),
        p.bio ? h('div', { class: 's so-pond-bio' }, p.bio) : null,
        h('div', { class: 's' },
          tr(`${p.alive} 尾在塘 · ${p.guarded} 尾保护中`, `${p.alive} fish · ${p.guarded} protected`),
          p.dishes ? h('span', { class: 'so-dish-tag' }, tr(`桌上 ${p.dishes} 道热菜`, `${p.dishes} hot ${p.dishes > 1 ? 'dishes' : 'dish'}`)) : null),
        h('div', { class: 's' }, p.kin > 0 ? tr(`邻里友好度 ${p.kin} · 加成 +${pct(p.bonus)}`, `Kinship ${p.kin} · bonus +${pct(p.bonus)}`) : tr('还不熟', 'Strangers')),
        h('div', { class: 'row', style: { marginTop: '6px' } },
          h('button', { class: 'btn jade', onclick: () => { close(); S.openTank(p.id); } }, tr('进院串门', 'Visit Yard')))));
    }
    body.append(npcGrid);
  }

  async function paintNews(body) {
    await pollNotices(false);
    if (!S.notices.length) body.append(h('p', { class: 'note' }, tr('没有新消息。', 'Nothing new.')));
    body.append(h('div', { class: 'so-news' }, S.notices.map((n) => h('div', { class: `so-notice ${n.seen ? '' : 'new'} k-${n.kind}` }, h('span', {}, noticeText(n)), h('small', {}, ago(n.at))))));
    if (S.notices.length) {
      await api('seen', { upto: S.notices[0].id });
      for (const n of S.notices) n.seen = 1;
      S.unseen = 0;
      S.ownerAlerts = 0;
      paintChip();
      if (ui.renderRail) ui.renderRail();
    }
  }

  /* ---------- a tank: mine to look after, or someone's to visit ---------- */

  let tankEl = null;
  let tankPanel = null;
  let tankCleanup = null;
  S.refreshOwnerPond = async ({ alert = false } = {}) => {
    if (!(S.online && S.user)) return null;
    await syncKept();
    if (alert) await pollNotices(true);
    return syncPond();
  };

  function bindTankPanelShield(panel) {
    let hover = false;
    const activePointers = new Set();
    const syncBlock = () => { game.uiBlockAq = !!(hover || activePointers.size); };
    const pointerDown = (e) => {
      hover = true;
      if (e.pointerId != null) activePointers.add(e.pointerId);
      syncBlock();
    };
    const pointerUp = (e) => {
      if (e.pointerId != null) activePointers.delete(e.pointerId);
      syncBlock();
    };
    const pointerEnter = () => { hover = true; syncBlock(); };
    const pointerLeave = () => { hover = false; syncBlock(); };
    const blockWheel = (e) => {
      hover = true;
      game.uiBlockAq = true;
      e.preventDefault();
      e.stopPropagation();
    };
    panel.addEventListener('pointerenter', pointerEnter);
    panel.addEventListener('pointerleave', pointerLeave);
    panel.addEventListener('pointerdown', pointerDown);
    panel.addEventListener('pointerup', pointerUp);
    panel.addEventListener('pointercancel', pointerUp);
    panel.addEventListener('wheel', blockWheel, { passive: false });
    return () => {
      panel.removeEventListener('pointerenter', pointerEnter);
      panel.removeEventListener('pointerleave', pointerLeave);
      panel.removeEventListener('pointerdown', pointerDown);
      panel.removeEventListener('pointerup', pointerUp);
      panel.removeEventListener('pointercancel', pointerUp);
      panel.removeEventListener('wheel', blockWheel);
      hover = false;
      activePointers.clear();
      game.uiBlockAq = false;
    };
  }

  S.closeTank = () => {
    if (!tankEl) return;
    if (tankCleanup) { tankCleanup(); tankCleanup = null; }
    tankEl.remove(); tankEl = null;
    tankPanel = null;
    if (ui.screen && ui.screen.id === 'so-tank') ui.screen = null;
    if (game.aq) {
      game.aq.focusFish && game.aq.focusFish(null);
      game.aq.setOwner && game.aq.setOwner(null);
    }
    S.tank = null;
    game.closeAquarium(); game.paused = false; game.uiBlock = false;
    const hud = document.getElementById('hud'); if (hud) hud.classList.remove('dim');
  };

  function countPondWater(fishList = []) {
    let fresh = 0, salt = 0;
    for (const f of (fishList || [])) {
      if (!f || !SPECIES[f.species]) continue;
      if (isSaltwaterFish(f.species)) salt++;
      else fresh++;
    }
    return { fresh, salt };
  }

  function syncAquariumWithData(d) {
    const items = (d.fish || []).map((f) => {
      const item = {
        kind: 'fish', id: f.species, lengthCm: f.cm, weightKg: f.kg, q: f.q, guarded: f.guarded, pondId: f.id
      };
      f._aqItem = item;
      return item;
    });
    d._aqItems = items;
    if (game.aq) {
      game.aq.fill(items);
      if (game.aq.setDishes) game.aq.setDishes(d.dishes || []);
      if (game.aq.setOwner) game.aq.setOwner(d.mine ? null : tr(`${d.owner.name}`, `${d.owner.name}`));
    }
    return items;
  }

  S.openTank = async (ownerId) => {
    let d = null;
    if (ownerId && Number(ownerId) < 0) {
      d = buildNpcPondData(Number(ownerId));
      if (!d) return;
    } else if (!ownerId) {
      if (S.online && S.user) {
        const synced = await S.refreshOwnerPond({ alert: true });
        if (synced) d = mergeLocalUnsyncedIntoMyPond(synced);
      }
      if (!d) d = buildLocalMyPond();
    } else {
      if (!S.online) return S.open('ponds');
      const r = await api('pond', { user: ownerId });
      if (!r.ok) {
        if (r.status === 401) return S.open('me');
        ui.toast(errText(r));
        return;
      }
      d = r.data;
    }
    S.tank = d;
    if (panelClose) panelClose();          // the panel goes; the tank takes the screen
    S.closeTank();
    if (ui.closeAquariumScreen) ui.closeAquariumScreen();
    else if (ui.screen) { ui.screen.remove(); ui.screen = null; }

    // Auto-select room & water type: open Outdoor Pond if unguarded fish exist, otherwise Indoor Giant Tank if only guarded fish exist!
    const outdoorList = (d.fish || []).filter((f) => !f.guarded);
    const indoorList = (d.fish || []).filter((f) => !!f.guarded);
    const startRoom = (outdoorList.length === 0 && indoorList.length > 0) ? 'tank' : 'pond';
    const roomSeedList = startRoom === 'tank' ? indoorList : outdoorList;
    const wc = countPondWater(roomSeedList.length ? roomSeedList : d.fish);
    const defaultWater = (d.npc && d.waterType) ? d.waterType : (wc.salt > wc.fresh ? 'salt' : 'fresh');

    game.openAquarium(startRoom);
    syncAquariumWithData(d);
    if (game.aq && game.aq.setWaterType) game.aq.setWaterType(defaultWater, { walkIn: false });
    if (game.aq && game.aq.setSceneMode) game.aq.setSceneMode(startRoom);
    game.paused = true;
    if (game.aq && game.aq.playWalkIn) game.aq.playWalkIn(1.0);
    const panel = h('div', { class: 'paper so-tankp' });
    tankEl = h('div', { class: 'screen so-tank', id: 'so-tank' }, panel);
    tankPanel = panel;
    ui.screen = tankEl;
    (document.getElementById('ui')).append(tankEl);
    const hud = document.getElementById('hud'); if (hud) hud.classList.add('dim');
    game.uiBlock = false;
    const releaseShield = bindTankPanelShield(panel);
    const onTankKey = (e) => { if (e.key === 'Escape') { sfx.click && sfx.click(); S.closeTank(); } };
    window.addEventListener('keydown', onTankKey);
    const offPondChanged = bus.on('social-pond-changed', () => {
      if (!tankPanel || !S.tank || !S.tank.mine) return;
      const next = S.pond ? mergeLocalUnsyncedIntoMyPond(S.pond) : buildLocalMyPond();
      S.tank = next;
      syncAquariumWithData(next);
      paintTank(tankPanel, next);
    });
    tankCleanup = () => {
      releaseShield();
      offPondChanged();
      window.removeEventListener('keydown', onTankKey);
    };
    paintTank(panel, d);
  };

  const thumb = (id) => {
    const artId = normalizeSpeciesArtId(id);
    return makeThumbImg(fishArt(artId), SPECIES[artId] ? spName(artId) : '');
  };

  function paintTank(panel, d) {
    panel.innerHTML = '';
    const mine = d.mine;
    const reload = async () => {
      let next = null;
      if (d.npc) next = buildNpcPondData(d.owner.id);
      else if (mine) {
        if (S.online && S.user) {
          await syncKept();
          const synced = await syncPond();
          next = synced ? mergeLocalUnsyncedIntoMyPond(synced) : buildLocalMyPond();
        } else {
          next = buildLocalMyPond();
        }
      } else {
        const res = await api('pond', { user: d.owner.id });
        next = res.ok ? res.data : null;
      }
      if (next) {
        S.tank = next;
        syncAquariumWithData(next);
        paintTank(panel, next);
      }
    };

    const curMode = (game.aq && game.aq.getSceneMode) ? game.aq.getSceneMode() : 'pond';
    const isPond = curMode === 'pond';
    const pondFishAll = (d.fish || []).filter((f) => !f.guarded);
    const tankFishAll = (d.fish || []).filter((f) => !!f.guarded);
    const roomFishAll = isPond ? pondFishAll : tankFishAll;
    const wc = countPondWater(roomFishAll);
    const curWater = (game.aq && game.aq.getWaterType) ? game.aq.getWaterType() : 'fresh';
    const isSalt = curWater === 'salt';

    const roomToggle = h('div', { class: 'seg', style: { display: 'flex', width: '100%', marginBottom: '6px' } },
      h('button', {
        class: isPond ? 'on' : '',
        style: { flex: '1', justifyContent: 'center' },
        title: tr('院子露天私家鱼塘：存放未设保护的日常留养鱼', 'Outdoor Private Pond: houses unprotected fish'),
        onclick: () => {
          if (isPond) return;
          sfx.click();
          if (game.aq && game.aq.setSceneMode) game.aq.setSceneMode('pond');
          if (mine && profile.settings) { profile.settings.aqMode = 'pond'; save(); }
          paintTank(panel, d);
        }
      }, tr(`🏡 私家鱼塘 (${pondFishAll.length})`, `🏡 Private Pond (${pondFishAll.length})`)),
      h('button', {
        class: !isPond ? 'on' : '',
        style: { flex: '1', justifyContent: 'center' },
        title: tr('客厅室内生态巨缸：专门存放受保护的镇宅大鱼（防偷防炸）', 'Indoor Ecological Giant Tank: houses protected trophy fish (raid-proof)'),
        onclick: () => {
          if (!isPond) return;
          sfx.click();
          if (game.aq && game.aq.setSceneMode) game.aq.setSceneMode('tank');
          if (mine && profile.settings) { profile.settings.aqMode = 'tank'; save(); }
          paintTank(panel, d);
        }
      }, tr(`🛡️ 室内生态巨缸 (${tankFishAll.length}/${d.slots})`, `🛡️ Indoor Tank (${tankFishAll.length}/${d.slots})`)));

    const waterToggle = h('div', { class: 'seg', style: { display: 'flex', width: '100%', marginBottom: '8px' } },
      h('button', {
        class: !isSalt ? 'on' : '',
        style: { flex: '1', justifyContent: 'center' },
        onclick: () => {
          if (!isSalt) return;
          sfx.click();
          if (game.aq && game.aq.setWaterType) game.aq.setWaterType('fresh');
          paintTank(panel, d);
        }
      }, tr(isPond ? `🌿 淡水鱼塘 (${wc.fresh})` : `🌿 淡水造景缸 (${wc.fresh})`, `🌿 Fresh (${wc.fresh})`)),
      h('button', {
        class: isSalt ? 'on' : '',
        style: { flex: '1', justifyContent: 'center' },
        onclick: () => {
          if (isSalt) return;
          sfx.click();
          if (game.aq && game.aq.setWaterType) game.aq.setWaterType('salt');
          paintTank(panel, d);
        }
      }, tr(isPond ? `🌊 海水潮池 (${wc.salt})` : `🌊 海水珊瑚缸 (${wc.salt})`, `🌊 Salt (${wc.salt})`)));

    const feedBtn = h('button', {
      class: 'btn jade so-feed-btn',
      onclick: () => {
        if (game.aq && game.aq.feed) {
          const n = game.aq.feed();
          if (n > 0 && sfx.plop) sfx.plop(0.26);
        }
      }
    }, tr('🌾 撒食逗鱼', '🌾 Feed Fish'));

    const poolTitleZh = !isPond ? '室内生态巨缸' : (isSalt ? '海水潮汐池' : '私家鱼塘');
    const poolTitleEn = !isPond ? 'Indoor Giant Tank' : (isSalt ? 'Saltwater Pool' : 'Private Pond');

    put(panel,
      h('button', { class: 'x so-x', 'aria-label': 'close', onclick: () => { sfx.click(); S.closeTank(); } }, '×'),
      h('h2', {}, mine ? tr(`我的${poolTitleZh}`, `My ${poolTitleEn}`) : (d.npc ? d.owner.name : tr(`${d.owner.name} 的${poolTitleZh}`, `${d.owner.name}'s ${poolTitleEn}`))),
      roomToggle,
      waterToggle,
      d.bio ? h('p', { class: 'note so-tank-bio' }, d.bio) : null,
      h('p', { class: 'note' }, tr(
        `私家鱼塘 ${pondFishAll.length} 尾 · 室内巨缸保护 ${tankFishAll.length}/${d.slots} 尾 · 总钓获 ${d.stats.landed} 尾`,
        `Outdoor Pond ${pondFishAll.length} · Indoor Protected ${tankFishAll.length}/${d.slots} · ${d.stats.landed} landed`
      )),
      h('div', { class: 'so-tank-tools' }, feedBtn));

    if (mine) {
      panel.append(h('div', { class: 'so-slots' },
        h('span', {}, tr('巨缸保护位', 'Tank Slots')),
        h('span', { class: 'pips' }, Array.from({ length: d.slots }, (_, i) => h('i', { class: i < tankFishAll.length ? 'on' : '' }))),
        h('small', {}, tr(`${tankFishAll.length}/${d.slots} · 受保护的鱼养在客厅室内生态巨缸里，偷不走也炸不死（图鉴每多 6 种扩容 1 格）。`, `${tankFishAll.length}/${d.slots} · Protected fish live indoors in your Giant Tank, safe from raids.`))));
    } else {
      const k = d.kinship || 0;
      panel.append(h('div', { class: 'so-kin' },
        h('span', {}, d.npc ? tr('邻里友好度', 'Kinship') : tr('亲密度', 'Kinship')), h('b', { class: 'num' }, k),
        h('div', { class: 'so-meter' }, h('i', { style: { width: `${Math.min(100, k)}%` } })),
        h('small', {}, tr(`钓大鱼和稀有鱼 +${pct(d.bonus || 0)}`, `big and rare fish +${pct(d.bonus || 0)}`))));
    }

    // Filtered fish for the active room (Pond = unprotected !guarded, Tank = protected guarded) & salinity!
    const shownFish = roomFishAll.filter((f) => SPECIES[f.species] && isSaltwaterFish(f.species) === isSalt);
    const otherWaterCount = isSalt ? wc.fresh : wc.salt;

    panel.append(h('div', { class: 'sec so-sec-row' },
      h('span', {}, !isPond
        ? tr(`🛡️ 室内生态巨缸保护中（${shownFish.length}）`, `🛡️ In Indoor Giant Tank (${shownFish.length})`)
        : (isSalt ? tr(`🌊 露天海水潮池（${shownFish.length}）`, `🌊 Outdoor Salt Pool (${shownFish.length})`) : tr(`🌿 露天淡水鱼塘（${shownFish.length}）`, `🌿 Outdoor Fresh Pond (${shownFish.length})`))),
      shownFish.length ? h('small', { class: 'so-focus-hint' }, tr('点鱼拉近细看', 'Click fish to zoom')) : null));

    if (!shownFish.length) {
      panel.append(h('p', { class: 'note' },
        otherWaterCount > 0
          ? tr(`当前${isSalt ? '海水' : '淡水'}侧空着（点上方切到${isSalt ? '淡水' : '海水'}侧有 ${otherWaterCount} 尾鱼正在游弋）。`, `Switch water tab above to see ${otherWaterCount} fish in the ${isSalt ? 'freshwater' : 'saltwater'} side.`)
          : !isPond
            ? (mine
              ? tr('室内生态巨缸目前空着。切到「🏡 私家鱼塘」点鱼行右侧「移入巨缸保护」，即可将心爱大鱼放进室内巨缸防偷防炸！', 'Indoor Giant Tank is empty. Switch to Private Pond and click "Protect in Tank" to house prized fish indoors!')
              : tr('主人还没有把鱼放进室内生态巨缸。', 'No protected fish in the indoor tank yet.'))
            : (tankFishAll.length > 0
              ? tr(`露天私家鱼塘目前没鱼（${mine ? '你的' : '主人的'} ${tankFishAll.length} 尾镇宅大鱼全部锁在「🛡️ 室内生态巨缸」里保护着呢！）。`, `All ${tankFishAll.length} prized fish are safely housed indoors in the Giant Tank!`)
              : tr('鱼塘还空空的。', 'The pond is currently empty.'))));
    }

    panel.append(h('div', { class: 'so-fish' }, shownFish.map((f, idx) => {
      const itemRef = f._aqItem || null;
      const isFocused = !!(game.aq && game.aq.focused && itemRef && game.aq.focused.c === itemRef);
      return h('div', {
        class: `so-f ${f.guarded ? 'guarded' : ''} ${isFocused ? 'focused' : ''}`.trim(),
        title: tr('点击拉近细看这条鱼（再点恢复全景）', 'Click to zoom in on this fish (click again to reset)'),
        onclick: (e) => {
          if (e.target && e.target.closest && e.target.closest('button')) return;
          if (!game.aq || !game.aq.focusFish || !itemRef) return;
          sfx.click && sfx.click();
          const same = !!(game.aq.focused && game.aq.focused.c === itemRef);
          const hit = game.aq.focusFish(same ? null : itemRef);
          panel.querySelectorAll('.so-fish > .so-f').forEach((el, k) => el.classList.toggle('focused', !!hit && k === idx));
        }
      },
        thumb(f.species),
        h('div', { class: 'so-fm' }, h('div', { class: 't' }, spName(f.species), f.guarded ? h('span', { class: 'so-shield', title: tr('养在室内生态巨缸保护中', 'Protected in Indoor Tank') }, tr('室内巨缸保护', 'Indoor Tank')) : null),
          h('div', { class: 's num' }, `${fmtKg(f.kg)} kg · ${f.cm} cm · Fida ${f.q}`,
            f.stolenFrom ? h('span', { class: 'so-from' }, tr(` · 从 ${f.stolenFrom} 家来的`, ` · from ${f.stolenFrom}'s`)) : null)),
        mine && h('div', { class: 'so-fa' },
          h('button', { class: `btn ${f.guarded ? '' : 'jade'}`, onclick: async (e) => {
            e.stopPropagation();
            const wantOn = !f.guarded;
            if (wantOn && tankFishAll.length >= d.slots) {
              sfx.wrong && sfx.wrong();
              ui.toast(tr(`室内生态巨缸保护位已满（${tankFishAll.length}/${d.slots}）！`, `Indoor Tank slots full (${tankFishAll.length}/${d.slots})!`));
              return;
            }
            e.currentTarget.disabled = true;
            const localMatch = (f.localItem && typeof f.localItem === 'object')
              ? f.localItem
              : profile.aquarium.find((c) => c.pondId === f.id) || itemRef;
            if (localMatch && S.toggleGuard) {
              const ok = await S.toggleGuard(localMatch, wantOn);
              if (!ok) { e.currentTarget && (e.currentTarget.disabled = false); return; }
            } else if (!d.localOnly && f.id > 0) {
              const r = await api('guard', { fish: f.id, on: wantOn });
              if (!r.ok) { ui.toast(errText(r)); e.currentTarget && (e.currentTarget.disabled = false); return; }
            }
            if (localMatch) { localMatch.guarded = wantOn; save(); }
            sfx.splash && sfx.splash(0.28);
            ui.toast(wantOn ? tr('已移入客厅室内生态巨缸重点保护！', 'Moved into Indoor Giant Tank!') : tr('已放回院子露天私家鱼塘（十分钟内不可再次移入巨缸）', 'Moved back to Outdoor Private Pond'));
            reload();
          } }, f.guarded ? tr('移回鱼塘', 'To Pond') : tr('移入巨缸保护', 'Protect in Tank'))));
    })));
    if (mine) paintMyHome(panel, d, reload);
    else paintVisit(panel, d, reload);
  }

  async function paintMyHome(panel, d, reload) {
    const dead = (S.online && S.user) ? await api('carcasses') : { ok: false };
    const dishes = (d && d.dishes && d.dishes.length) ? d.dishes : S.myDishes();
    if (dishes && dishes.length) {
      panel.append(h('div', { class: 'sec' }, tr('饭桌上', 'On the table')),
        h('div', { class: 'so-dishes' }, dishes.map((x) => dishCard(x, null))),
        h('p', { class: 'note' }, tr('朋友来串门看到岸边木桌上的热菜，品尝后会涨亲密度。菜放三天就凉透撤下了。', 'Visiting friends see these dishes on your waterside table and grow closer when they eat.')));
    } else {
      panel.append(h('div', { class: 'sec' }, tr('饭桌上', 'On the table')), h('p', { class: 'note' }, tr('桌上空着。把钓到的鱼“做成菜”，就会摆在庭院木桌上招待朋友。', 'The table is empty. Cook a catch and it waits on your courtyard table for friends.')));
    }
    if (dead.ok && dead.data.carcasses.length) {
      const row = (c) => h('div', { class: 'so-f dead' }, thumb(c.species),
        h('div', { class: 'so-fm' }, h('div', { class: 't' }, spName(c.species)),
          h('div', { class: 's num' }, `${fmtKg(c.kg)} kg · ${tr('死鱼，只能卖', 'dead: sell only')}`)),
        h('div', { class: 'so-fa' }, h('button', { class: 'btn seal', onclick: async (e) => {
          e.stopPropagation();
          e.currentTarget.disabled = true; await S.sellCarcass(c); reload();
        } }, `${tr('卖', 'Sell')} +${c.price}`)));
      panel.append(h('div', { class: 'sec' }, tr('炸到的鱼', 'Blasted fish')), h('div', { class: 'so-fish' }, dead.data.carcasses.map(row)));
    }
  }

  function dishCard(x, onEat, opts = {}) {
    const k = kitchen(x.kitchen);
    const age = Date.now() / 1000 - x.at;
    const warm = age < 6 * 3600;
    const customTitle = zh() ? x.titleZh : (x.titleEn || x.titleZh);
    const kLabel = k ? (zh() ? k.zh : k.en) : x.kitchen;
    const dishLabel = customTitle || kLabel || spName(x.species);
    return h('div', { class: `so-dish ${warm ? 'warm' : ''}` },
      h('div', { class: 'so-plate' }, makeThumbImg(mealArt(x.dishId, x.species), dishLabel), warm && h('span', { class: 'steam' }, h('i'), h('i'), h('i'))),
      h('div', { class: 'so-fm' },
        h('div', { class: 't' }, customTitle || kLabel, h('span', { class: 'st' }, '★'.repeat(x.stars || 4))),
        h('div', { class: 's' }, `${customTitle && kLabel ? kLabel + ' · ' : ''}${spName(x.species)} · ${fmtKg(x.kg)} kg · ${ago(x.at)}`)),
      onEat && h('button', { class: 'btn seal', disabled: !!opts.disabled, onclick: onEat }, opts.label || tr('吃', 'Eat')));
  }

  function paintVisit(panel, d, reload) {
    const ra = d.raid;
    // NPC courtyard visit: daily complimentary tasting (8-min light meal buff via P.grantMealBuff) + live raid!
    if (d.npc) {
      panel.append(h('div', { class: 'sec' }, tr('待客饭桌', 'Courtyard Banquet Table')));
      if (!d.dishes.length) {
        panel.append(h('p', { class: 'note' }, tr('今天没做菜。', 'Nothing cooked today.')));
      } else {
        panel.append(
          h('div', { class: 'so-dishes' }, d.dishes.map((x) => dishCard(x, (e) => {
            if (d.tastedToday) return;
            e.currentTarget.disabled = true;
            const kinRes = recordNpcTasting(d.owner.id);
            const sp = SPECIES[x.species];
            const mealRes = P.grantMealBuff(
              x.dishId || 'qingzheng',
              { kind: 'fish', id: x.species, weightKg: x.kg, q: x.q || 85, rarity: (sp && sp.rarity) || 1 },
              { durationMs: 8 * 60 * 1000, potency: 0.55, stars: x.stars || 4, kitchen: x.kitchen, grantRewards: false, xp: 8 }
            );
            sfx.coin && sfx.coin();
            paintChip();
            const dishLabel = zh() ? (x.titleZh || spName(x.species)) : (x.titleEn || spName(x.species));
            const buffLabel = mealRes && mealRes.buff ? (zh() ? mealRes.buff.titleZh : mealRes.buff.titleEn) : '';
            ui.toast(tr(
              `尝了【${dishLabel}】！友好度 +${kinRes.hearts}（当前 ${kinRes.kinship}），获得 8 分钟「${buffLabel}」轻食补增益！`,
              `Tasted ${dishLabel}! Kinship +${kinRes.hearts} (${kinRes.kinship}) & 8 min "${buffLabel}" light meal buff!`
            ));
            reload();
          }, { disabled: d.tastedToday, label: d.tastedToday ? tr('今日已尝', 'Tasted') : tr('免费品尝', 'Taste') }))),
          h('p', { class: 'note' }, d.tastedToday
            ? tr('今天已经在这家尝过热菜啦（每家每天限尝 1 次），明天再来蹭饭吧！', 'Already tasted a dish here today (1 free tasting per neighbor per day)—come back tomorrow!')
            : tr('邻家好客！点击品尝可涨友好度，并立即获得 8 分钟轻食补余香增益（每家每天限尝 1 次）。', 'Hospitality treat! Taste a dish for +6 kinship and an 8-minute light angling buff (once per home per day).'))
        );
      }
      const noStealLeft = ra.stealsLeft <= 0;
      panel.append(
        h('div', { class: 'sec' }, tr('潜入塘边', 'At the Pond')),
        h('p', { class: 'note' }, noStealLeft
          ? tr('这家塘主今天已经被惊动盯紧了，明天再来下手吧（仍可下场参观）。', 'The owner is on high alert after earlier raids today—try again tomorrow!')
          : tr(`池中养着 ${d.fish.length} 尾好鱼（${d.guarded} 尾挂着护鱼金罩不可偷炸，其余今天还能顺手牵羊 ${ra.stealsLeft} 尾，小心塘主警戒！）。`,
            `${d.fish.length} fish in the pond (${d.guarded} under golden protection shields; up to ${ra.stealsLeft} steals left today—watch out for the owner!).`)),
        h('div', { class: 'so-acts' },
          h('button', { class: 'btn seal', onclick: () => { sfx.click(); S.visitPond(d); } }, tr('🎣 去偷鱼 · 潜入邻塘', '🎣 Raid Pond')))
      );
      return;
    }

    // Real online player's home
    panel.append(h('div', { class: 'sec' }, tr('饭桌上', 'On the table')));
    if (!d.dishes.length) panel.append(h('p', { class: 'note' }, tr('今天没做菜。', 'Nothing cooked today.')));
    else panel.append(h('div', { class: 'so-dishes' }, d.dishes.map((x) => dishCard(x, async (e) => {
      if (!S.user) { S.closeTank(); S.open('me'); return; }
      e.currentTarget.disabled = true;
      const r = await api('eat', { dish: x.id });
      if (!r.ok) { ui.toast(errText(r)); reload(); return; }
      sfx.coin && sfx.coin();
      setLuck(r.data.luck);
      if (S.me) S.me.luck = r.data.luck;
      paintChip();
      ui.toast(tr(`吃好了。亲密度 +${r.data.hearts}，现在 ${r.data.kinship}；钓大鱼和稀有鱼 +${pct(r.data.bonus)}`,
        `Lovely. Kinship +${r.data.hearts}, now ${r.data.kinship}; big and rare fish +${pct(r.data.bonus)}`));
      reload();
    }, { label: !S.user ? tr('登录品尝', 'Sign in to eat') : tr('吃', 'Eat') }))), h('p', { class: 'note' }, !S.user
      ? tr('登录自己的账号后即可品尝主人招待的热菜，涨亲密度获大鱼加成！', 'Sign in to taste dishes on the table and earn kinship luck bonuses!')
      : tr(`同一家一天最多吃 ${S.me ? S.me.rules.meals_pair_day : 3} 顿，越吃涨得越少。今天在这儿吃了 ${d.mealsHere || 0} 顿。`,
        `At most ${S.me ? S.me.rules.meals_pair_day : 3} meals a day at one home, each worth less. Eaten here today: ${d.mealsHere || 0}.`)));
    // and the outdoor pond (protected fish live indoors in the Giant Tank, so only unguarded outdoor fish can be raided!)
    const outdoorUnguarded = (d.fish || []).filter((f) => !f.guarded);
    const blocked = !S.user ? tr('请先登录账号并钓上 3 条鱼，即可潜入塘边偷鱼互动。', 'Sign in and land 3 fish of your own to raid this pond.')
      : !outdoorUnguarded.length ? tr('主人把好鱼全锁进客厅室内生态巨缸了，院子露天私家鱼塘里现在没有可偷的鱼！', 'All prized fish are locked indoors in the Giant Tank; the outdoor pond is empty!')
      : ra.needCatches > 0 ? tr(`先自己钓上 ${ra.needCatches} 条鱼才能去塘边。`, `Land ${ra.needCatches} more fish of your own first.`)
        : ra.ownerLossesLeft <= 0 ? tr('这家今天丢得够多了。', 'This pond has lost enough today.') : null;
    panel.append(h('div', { class: 'sec' }, tr('院子鱼塘偷鱼', 'Outdoor Pond Raid')),
      h('p', { class: 'note' }, blocked || tr(`露天鱼塘里有 ${outdoorUnguarded.length} 尾未进巨缸的鱼！今天还能偷 ${ra.stealsLeft} 条${ra.stealWait ? `（${wait(ra.stealWait)}后）` : ''}；雷管${ra.blastWait ? `要等 ${wait(ra.blastWait)}` : '现在能扔'}（室内生态巨缸里的鱼绝对安全）。`,
        `${outdoorUnguarded.length} unprotected fish in the outdoor pond! ${ra.stealsLeft} steals left today; fish inside the Indoor Giant Tank are completely safe.`)),
      h('div', { class: 'so-acts' },
        !S.user
          ? h('button', { class: 'btn seal', onclick: () => { sfx.click(); S.closeTank(); S.open('me'); } }, tr('登录账号参与互动', 'Sign in to raid'))
          : h('button', { class: 'btn seal', disabled: !!blocked, onclick: () => { sfx.click(); S.visitPond(d); } }, tr('潜入露天鱼塘下网', 'Raid Outdoor Pond'))));
  }

  /* ---------- the raid, played out at the neighbour swim with the owner's real outdoor pond fish ---------- */

  S.visitPond = (d) => {
    const curWater = (game.aq && game.aq.getWaterType) ? game.aq.getWaterType() : 'fresh';
    const wantSalt = curWater === 'salt';
    const outdoorOnly = (d.fish || []).filter((f) => !f.guarded);
    const poolFish = outdoorOnly.filter((f) => SPECIES[f.species] && isSaltwaterFish(f.species) === wantSalt);
    S.closeTank();
    S.raid = {
      owner: d.owner.id,
      npc: !!d.npc || d.owner.id < 0,
      name: d.owner.name,
      waterType: poolFish.length ? curWater : (outdoorOnly.some((f) => isSaltwaterFish(f.species)) ? 'salt' : 'fresh'),
      fish: poolFish.length ? poolFish : outdoorOnly,
      raid: d.raid
    };
    S.blast = null;
    ui.go('neighbor', 'raid');
  };

  /* the neighbour swim is built with the owner's real fish (game_slimshi passes raidInfo() to
     the spot builder); here the protected ones get their ring and the owner's sign is theirs */
  S.raidInfo = () => (S.raid ? {
    owner: S.raid.owner, name: S.raid.name,
    // the spot builder reads species as id; the pond row id travels as pondId
    fish: S.raid.fish.filter((f) => SPECIES[f.species]).map((f) => ({ id: f.species, q: f.q, cm: f.cm, pondId: f.id, guarded: f.guarded }))
  } : null);

  /* a dashed ring on the surface over each protected fish, like a float line laid round it */
  const MARK_MAT = new THREE.MeshBasicMaterial({ color: 0xb8f0d4, transparent: true, opacity: 0.85, depthWrite: false });
  const MARK_GEO = (() => {
    const T = 48;
    const g = new THREE.RingGeometry(0.42, 0.48, T, 1, 0, Math.PI * 2);
    // RingGeometry keeps the inner circle's vertices first, then the outer; drop every fourth segment
    const idx = [];
    for (let i = 0; i < T; i++) if (i % 4 !== 3) idx.push(i, i + T + 1, i + 1, i + T + 1, i + T + 2, i + 1);
    g.setIndex(idx);
    return g;
  })();

  bus.on('spot-loaded', ({ spot }) => {
    if (!spot || spot.id !== 'neighbor' || !S.raid || !game.spot) return;
    const sp = game.spot;
    if (sp.__socialMarks) return;
    sp.__socialMarks = true;
    sp.__socialOwner = S.raid.owner;
    const marks = [];
    for (const s of sp.fishes) {
      if (!s.guarded) continue;
      const m = new THREE.Mesh(MARK_GEO, MARK_MAT);
      m.rotation.x = -Math.PI / 2; m.renderOrder = 8;
      m.scale.setScalar(clamp((s.f.group.scale.x * 100) / 60, 0.7, 1.6));
      sp.root.add(m);
      marks.push({ m, s });
    }
    const up = sp.update;
    sp.update = (dt, t) => {
      up.call(sp, dt, t);
      const e = game.camera.position;
      for (const { m, s } of marks) {
        m.visible = s.alive;
        const p = s.f.group.position;
        // laid on the surface where the line of sight to the fish crosses it, so from the bank the
        // ring sits round the fish and not a hand's width beyond it (the fish swims ~0.5 m down)
        const wy = (game.water && game.water.heightAt ? game.water.heightAt(p.x, p.z, game.time) : 0) + 0.03;
        const k = e.y > p.y ? clamp((e.y - wy) / (e.y - p.y), 0, 1) : 1;
        m.position.set(e.x + (p.x - e.x) * k, wy, e.z + (p.z - e.z) * k);
        m.rotation.z += dt * 0.4;
      }
    };
    // a charge here kills what the server says (or up to 3 unprotected fish in an NPC pond)
    sp.blastFish = () => {
      const out = [];
      if (S.raid && (S.raid.npc || S.raid.owner < 0)) {
        for (const s of sp.fishes) {
          if (!s.alive || s.guarded) continue;
          s.alive = false;
          if (s.pondId) markNpcStolen(S.raid.owner, s.pondId);
          out.push(s);
          if (out.length >= 3) break;
        }
        return out;
      }
      const res = S.blast && S.blast.result;
      if (res) for (const d of res.dead) { const s = sp.fishes.find((x) => x.pondId === d.fish && x.alive); if (s) { s.alive = false; out.push(s); } }
      setTimeout(() => tagFloaters(res ? res.dead : []), 0);
      return out;
    };
    if (S.raid.fish.length === 0) ui.toast(tr('塘里没有鱼。', 'There are no fish in this pond.'));
    else ui.toast(tr(`${S.raid.name}。带保护圈的偷不走也炸不死。`, `${S.raid.name}. Fish under a ring are protected.`));
  });

  // the floating dead fish carry their carcass id, so the slip can offer a sale
  function tagFloaters(dead) {
    for (const d of dead) {
      const s = game.spot.fishes.find((x) => x.pondId === d.fish);
      const fl = s && game.floaters.find((f) => f.model === s.f);
      if (fl && fl.c) { fl.c.carcass = d.carcass; fl.c.price = d.price; }
    }
  }

  /* modes_slimshi createRaid asks here first: true means this click was handled */
  S.raidClick = (R, target) => {
    if (!S.raid || !target || !target.pondId) return false;
    if (target.guarded) { ui.toast(ERR_ZH.guarded && zh() ? ERR_ZH.guarded : 'That fish is protected.'); R.cool = 0.8; sfx.wrong && sfx.wrong(); return true; }
    if (S.raid.npc || S.raid.owner < 0) {
      const maxSteals = S.raid.raid && S.raid.raid.stealsLeft != null ? S.raid.raid.stealsLeft : 2;
      if (R.steals >= Math.max(1, maxSteals) || maxSteals <= 0) {
        bus.emit('toast', 'caught');
        return true;
      }
      const pos = target.f.group.position.clone();
      R.state = 'netting';
      R.cool = 1.5;
      const ok = Math.random() < 0.72;
      if (!ok) target.dart = 1.5;
      game.netScoop(pos, () => {
        if (!ok) { bus.emit('toast', 'netMiss'); R.state = 'ready'; return; }
        target.alive = false;
        target.f.group.visible = false;
        R.steals++;
        markNpcStolen(S.raid.owner, target.pondId);
        const orig = S.raid.fish.find((x) => x.id === target.pondId);
        const sp = SPECIES[target.id];
        const c = makeFish(target.id, sp, target.q);
        if (orig) { c.lengthCm = orig.cm; c.weightKg = orig.kg; }
        c.stolen = true;
        c.from = S.raid.name;
        R.state = 'reveal';
        bus.emit('landed', c);
      });
      return true;
    }
    const pos = target.f.group.position.clone();
    R.state = 'netting'; R.cool = 1.5;
    const verdict = api('steal', { owner: S.raid.owner, fish: target.pondId });
    game.netScoop(pos, () => {
      verdict.then((r) => {
        if (!r.ok) { target.dart = 1.5; ui.toast(errText(r)); R.state = 'ready'; return; }
        if (!r.data.ok) { target.dart = 1.5; bus.emit('toast', 'netMiss'); R.state = 'ready'; return; }
        target.alive = false; target.f.group.visible = false;
        const f = r.data.fish;
        const c = makeFish(f.species, SPECIES[f.species], f.q);
        c.lengthCm = f.cm; c.weightKg = f.kg; c.stolen = true; c.pondId = f.id; c.from = S.raid.name;
        R.state = 'reveal';
        bus.emit('landed', c);
      });
    });
    return true;
  };

  // the charge is settled when it is thrown; the fuse gives the answer time to arrive
  const throwStick = game.blast;
  game.blast = () => {
    if (S.raid && game.spot && game.spot.__socialOwner === S.raid.owner) {
      if (S.raid.npc || S.raid.owner < 0) return throwStick();
      const ra = S.raid.raid || {};
      if (ra.blastWait > 0) { ui.toast(tr(`雷管要等 ${wait(ra.blastWait)}。`, `Dynamite in ${wait(ra.blastWait)}.`)); return false; }
      const ok = throwStick();
      if (!ok) return ok;
      const b = { result: null };
      b.promise = api('blast', { owner: S.raid.owner }).then((r) => {
        if (r.ok) { b.result = r.data; } else { b.result = { dead: [] }; ui.toast(errText(r)); }
        return b.result;
      });
      S.blast = b;
      return ok;
    }
    return throwStick();
  };

  S.sellCarcass = async (c) => {
    const r = await api('sell', { carcass: c.carcass });
    if (!r.ok) { ui.toast(errText(r)); return 0; }
    profile.coins += r.data.coins; save();
    sfx.coin && sfx.coin();
    ui.toast(tr(`卖了 ${r.data.coins} 金币。塘主会收到消息。`, `Sold for ${r.data.coins} coins. The owner will hear of it.`));
    bus.emit('tasks-changed');
    return r.data.coins;
  };

  /* ---------- boot ---------- */

  S.api = api;
  S.state = () => ({ online: S.online, user: S.user && S.user.name, userId: S.user && S.user.id, luck: S.me && S.me.luck, raid: S.raid && S.raid.name, unseen: S.unseen });
  S.tankData = () => S.tank;
  (async () => {
    renderTitleAuth();
    await ping();
    if (S.online && S.user) {
      await syncAccountSave('boot');
      await refreshMe();
      await pollNotices(false);
      syncPond();
    } else if (!S.online && retryIn <= 5000) {
      retryTimer = setTimeout(async () => {
        if (await ping() && S.user) { await syncAccountSave('boot'); await refreshMe(); await pollNotices(false); syncPond(); }
        paintChip();
        renderTitleAuth();
      }, 4000);
    }
    paintChip();
    renderTitleAuth();
  })();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.user) pollNotices(true); });
  return S;
}

function put(el, ...kids) { for (const k of kids.flat()) if (k != null && k !== false && k !== '') el.append(k); return el; }

/* Attach once the game has booted (index.html loads this module after main). */
const boot = setInterval(() => {
  const F = window.__fida;
  if (!F || !F.game || !F.ui || !F.ui.h || F.game.social) return;
  clearInterval(boot);
  const s = createSocial(F.game, F.ui, F.engine);
  F.game.social = s; F.ui.social = s; F.social = s;
  if (s.renderTitleAuth) s.renderTitleAuth();
}, 120);
