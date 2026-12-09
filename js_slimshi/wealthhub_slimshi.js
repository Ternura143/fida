/* Fida Wealth Hub · 致富宝典 + 全游戏集中充值补给中心 (wealthhub_slimshi.js)
   Self-contained Slim-UI modal. Plug into ui_slimshi.js in ~5 lines:

     import { WEALTH_ICON_SVG, wealthClaimableCount, openWealthHub } from './wealthhub_slimshi.js';
     rail.add({ id: 'wealth', group: 'grow', order: 5, icon: WEALTH_ICON_SVG,
       label: () => (profile.settings.lang !== 'en' ? '赚钱' : 'Wealth'),
       count: () => wealthClaimableCount({ ui, profile }) || null,
       hot: () => !!wealthClaimableCount({ ui, profile }), goldDot: true,
       run: () => openWealthHub({ ui, game, initialTab: 'all' }) });
*/

import { TOPUPS, SPOTS, RANKS } from './content_slimshi.js';
import { profile, save, sellValue, sellDeadAll, buySpot, spotOpen } from './profile_slimshi.js';
import { sfx } from './audio_slimshi.js';

const STYLE_ID = 'fida-wealthhub-slimshi-style';

/* Coin-stack yuanbao with a + sparkle — matches ICON.* stroke language in ui_slimshi.js. */
export const WEALTH_ICON_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="10.4" cy="17.7" rx="6.3" ry="2.05"/><path d="M4.1 17.7v-2.15c0-1.12 2.82-2.05 6.3-2.05s6.3.93 6.3 2.05V17.7"/><ellipse cx="10.4" cy="15.55" rx="6.3" ry="2.05"/><path d="M5.6 11.15c.35-1.85 2.25-3.05 4.8-3.05s4.45 1.2 4.8 3.05l-.75 2.15c-.18.58-1.85 1.05-4.05 1.05s-3.87-.47-4.05-1.05z"/><path d="M18.15 3.45v4.5M15.9 5.7h4.5"/><path d="M20.55 9.55l.48 1.12 1.12.48-1.12.48-.48 1.12-.48-1.12-1.12-.48 1.12-.48z" fill="currentColor" stroke="none"/></svg>';

/* Live armory charges 1,500 for ×10. The 50-pack uses the 700:150 bulk ratio → 7,000. */
const CHUM_PACKS = [
  { n: 10, coins: 1500 },
  { n: 50, coins: 7000 }
];

const TOPUP_META = {
  6: {
    tagZh: '新手启航包',
    tagEn: 'Starter Voyage',
    blurbZh: '即刻解锁进阶饵料与鱼线',
    blurbEn: 'Unlock better bait and line right away',
    bonus: 0,
    pct: '',
    hot: false,
    crown: false
  },
  30: {
    tagZh: '路亚 / 飞蝇进阶包',
    tagEn: 'Lure & Fly Kit',
    blurbZh: '含 +20,000 赠金 · +6.7%',
    blurbEn: 'Includes +20,000 bonus · +6.7%',
    bonus: 20000,
    pct: '+6.7%',
    hot: false,
    crown: false
  },
  128: {
    tagZh: '远洋船长重装包',
    tagEn: 'Offshore Captain Pack',
    blurbZh: '含 +120,000 赠金 · +9.4%',
    blurbEn: 'Includes +120,000 bonus · +9.4%',
    bonus: 120000,
    pct: '+9.4%',
    hot: true,
    crown: false
  },
  648: {
    tagZh: '庄园大亨至尊金库',
    tagEn: 'Estate Treasury',
    blurbZh: '含 +1,020,000 赠金 · +15.7%',
    blurbEn: 'Includes +1,020,000 bonus · +15.7%',
    bonus: 1020000,
    pct: '+15.7%',
    hot: false,
    crown: true
  }
};

function zhNow(p = profile) {
  return !p || !p.settings || p.settings.lang !== 'en';
}

function Z(zh, en, p = profile) {
  return zhNow(p) ? zh : en;
}

function fmtCoins(n, p = profile) {
  const v = Math.round(Number(n) || 0);
  return v.toLocaleString(zhNow(p) ? 'zh-CN' : 'en-US');
}

function isLiveFish(c) {
  if (!c) return false;
  if (c.kind === 'dead' || c.dead) return false;
  if (c.kind && c.kind !== 'fish') return false;
  return true;
}

function pondValuation(p = profile) {
  const list = (p && Array.isArray(p.aquarium)) ? p.aquarium : [];
  let coins = 0;
  let count = 0;
  for (const c of list) {
    if (!isLiveFish(c)) continue;
    coins += sellValue({ ...c, kind: 'fish' }) || 0;
    count += 1;
  }
  return { coins, count };
}

function deadValuation(p = profile) {
  const list = (p && Array.isArray(p.dead)) ? p.dead : [];
  let coins = 0;
  for (const c of list) {
    if (!c) continue;
    coins += sellValue({ ...c, kind: 'dead' }) || 0;
  }
  return { coins, count: list.length };
}

function claimableQuests(ui) {
  try {
    const n = ui && ui.meta && typeof ui.meta.claimable === 'function' ? ui.meta.claimable() : 0;
    return Math.max(0, Number(n) || 0);
  } catch (_) {
    return 0;
  }
}

function pendingBistro(ui) {
  try {
    const n = ui && ui.izakaya && typeof ui.izakaya.pendingRewards === 'function' ? ui.izakaya.pendingRewards() : 0;
    return Math.max(0, Number(n) || 0);
  } catch (_) {
    return 0;
  }
}

export function wealthClaimableCount({ ui, profile: p } = {}) {
  const src = p || profile;
  const deadN = (src && Array.isArray(src.dead)) ? src.dead.length : 0;
  return claimableQuests(ui) + pendingBistro(ui) + deadN;
}

function buyableSpots(p = profile) {
  return SPOTS.filter((s) => s && s.lock && s.lock.type === 'buy' && !spotOpen(s) && !(p.spots && p.spots[s.id]));
}

function pulseHud(ui) {
  if (!ui) return;
  if (typeof ui.renderLedger === 'function') ui.renderLedger();
  if (typeof ui.renderRail === 'function') ui.renderRail();
  if (typeof ui.refresh === 'function') ui.refresh();
}

function playCoin() {
  try { sfx.coin && sfx.coin(); } catch (_) { /* audio may be locked */ }
}

function playWrong() {
  try { sfx.wrong && sfx.wrong(); } catch (_) { /* audio may be locked */ }
}

function playClick() {
  try { sfx.click && sfx.click(); } catch (_) { /* audio may be locked */ }
}

function toast(ui, zhMsg, enMsg, tone) {
  if (!ui || typeof ui.toast !== 'function') return;
  ui.toast(Z(zhMsg, enMsg), tone ? { tone } : {});
}

function rollNumber(el, from, to, ms = 560) {
  if (!el) return;
  const a = Number(from) || 0;
  const b = Number(to) || 0;
  if (a === b) {
    el.textContent = fmtCoins(b);
    return;
  }
  el.classList.add('wh-roll');
  const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const tick = (now) => {
    const t = Math.min(1, ((now || Date.now()) - t0) / ms);
    const e = 1 - Math.pow(1 - t, 3);
    el.textContent = fmtCoins(Math.round(a + (b - a) * e));
    if (t < 1) {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
      else setTimeout(() => tick(Date.now()), 16);
    } else {
      el.textContent = fmtCoins(b);
      el.classList.remove('wh-roll');
    }
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick);
  else tick(t0);
}

function ensureWealthStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
    #wealth-hub-slimshi.wh-paper{
      width:min(880px,100%);
      display:flex;flex-direction:column;gap:12px;
      font-family:var(--serif,'Noto Serif SC',serif);
      color:var(--ink,#13283b);
    }
    #wealth-hub-slimshi .wh-kicker{
      margin:0;font-size:11.5px;letter-spacing:.18em;text-transform:uppercase;
      color:#8a5a12;font-weight:650;
    }
    #wealth-hub-slimshi .wh-title-row{
      display:flex;align-items:flex-start;gap:10px;min-width:0;padding-right:36px;
    }
    #wealth-hub-slimshi .wh-title-ico{
      flex:0 0 auto;width:28px;height:28px;margin-top:6px;color:#b5832e;
    }
    #wealth-hub-slimshi .wh-title-ico svg{width:28px;height:28px;display:block;}
    #wealth-hub-slimshi h2.wh-title{
      margin:2px 0 0;font-size:clamp(22px,5.4vw,30px);font-weight:700;letter-spacing:.04em;
      color:var(--ink,#13283b);line-height:1.25;min-width:0;
    }
    #wealth-hub-slimshi .wh-lead{
      margin:4px 0 0;font-size:13px;line-height:1.55;color:var(--ink-2,#244562);
    }
    #wealth-hub-slimshi .wh-banner{
      position:sticky;top:0;z-index:3;
      display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;
      padding:10px;border-radius:18px;
      background:
        linear-gradient(180deg,rgba(255,252,244,.96),rgba(246,234,208,.78)),
        radial-gradient(120% 80% at 100% 0%,rgba(232,197,114,.28),transparent 62%);
      box-shadow:0 1px 0 rgba(255,255,255,.92) inset, 0 10px 28px -16px rgba(138,90,18,.28);
    }
    #wealth-hub-slimshi .wh-stat{
      min-width:0;padding:10px 12px;border-radius:14px;
      background:rgba(255,255,255,.72);
      box-shadow:0 1px 0 rgba(255,255,255,.9) inset;
      display:flex;flex-direction:column;gap:4px;align-items:flex-start;
    }
    #wealth-hub-slimshi .wh-stat b{
      font-size:11.5px;font-weight:650;color:#8a5a12;letter-spacing:.02em;
    }
    #wealth-hub-slimshi .wh-stat em{
      font-style:normal;font-size:clamp(16px,4.2vw,22px);font-weight:700;
      font-variant-numeric:tabular-nums;color:#6e4206;line-height:1.15;
      font-family:var(--sl-num-font,'Inter',var(--serif,serif));
    }
    #wealth-hub-slimshi .wh-stat small{
      font-size:11.5px;color:var(--ink-3,#385b7a);line-height:1.35;
    }
    #wealth-hub-slimshi .wh-stat .wh-inline{
      display:flex;flex-wrap:wrap;gap:6px;align-items:center;width:100%;
    }
    #wealth-hub-slimshi .wh-roll{color:#b5832e;}
    #wealth-hub-slimshi .wh-tabs{
      display:flex;flex-wrap:wrap;gap:6px;padding:4px;
      background:var(--sl-wash,#e5effa);border-radius:999px;width:100%;
    }
    #wealth-hub-slimshi .wh-tab{
      flex:1 1 120px;min-height:36px;min-width:0;
      border:0;border-radius:999px;padding:8px 12px;
      background:transparent;color:var(--ink-2,#244562);
      font:inherit;font-size:13px;font-weight:650;cursor:pointer;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
    }
    #wealth-hub-slimshi .wh-tab.on{
      background:linear-gradient(180deg,#fff8ee,#f3e4c8);
      color:#6e4206;
      box-shadow:0 1px 0 rgba(255,255,255,.9) inset, 0 6px 16px -8px rgba(138,90,18,.35);
    }
    #wealth-hub-slimshi .wh-body{
      display:flex;flex-direction:column;gap:14px;min-width:0;
    }
    #wealth-hub-slimshi .wh-sec-h{
      display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:6px;
      margin:2px 0 0;
    }
    #wealth-hub-slimshi .wh-sec-h h3{
      margin:0;font-size:16px;font-weight:700;color:var(--ink,#13283b);letter-spacing:.02em;
    }
    #wealth-hub-slimshi .wh-sec-h span{
      font-size:12px;color:var(--ink-3,#385b7a);
    }
    #wealth-hub-slimshi .wh-topups{
      display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;
    }
    #wealth-hub-slimshi .wh-pack{
      position:relative;text-align:left;min-width:0;
      display:flex;flex-direction:column;align-items:flex-start;gap:6px;
      padding:14px 14px 12px;border-radius:18px;border:0;cursor:pointer;
      background:linear-gradient(180deg,#ffffff,rgba(255,248,238,.92));
      box-shadow:0 8px 22px -12px rgba(20,42,64,.16);
      font:inherit;color:inherit;
      transition:transform .26s var(--sl-spring,cubic-bezier(.34,1.56,.64,1)),box-shadow .2s ease;
    }
    #wealth-hub-slimshi .wh-pack:hover{
      transform:translateY(-2px);
      box-shadow:0 16px 32px -16px rgba(138,90,18,.28);
    }
    #wealth-hub-slimshi .wh-pack.hot{
      background:linear-gradient(180deg,#fff8ee,#f7e3c0);
      box-shadow:0 8px 22px -12px rgba(181,131,46,.32), 0 0 0 1.5px rgba(201,163,106,.45);
    }
    #wealth-hub-slimshi .wh-pack.crown{
      background:linear-gradient(165deg,#fffdf6 0%,#f6ead0 48%,#edd39a 140%);
    }
    #wealth-hub-slimshi .wh-pack .wh-yuan{
      font-size:13px;font-weight:700;color:#8a5a12;
    }
    #wealth-hub-slimshi .wh-pack .wh-gain{
      font-size:clamp(18px,4.6vw,24px);font-weight:700;color:#6e4206;line-height:1.15;
      font-variant-numeric:tabular-nums;
    }
    #wealth-hub-slimshi .wh-pack .wh-tag{font-size:13px;font-weight:650;color:var(--ink,#13283b);}
    #wealth-hub-slimshi .wh-pack .wh-blurb{font-size:12px;line-height:1.4;color:var(--ink-3,#385b7a);}
    #wealth-hub-slimshi .wh-ribbon{
      position:absolute;top:10px;right:10px;
      min-height:22px;padding:2px 8px;border-radius:999px;
      background:#b3352a;color:#fffaf2;font-size:10.5px;font-weight:700;letter-spacing:.04em;
    }
    #wealth-hub-slimshi .wh-ribbon.gold{
      background:linear-gradient(180deg,#e8c872,#b5832e);color:#3f2a08;
    }
    #wealth-hub-slimshi .wh-grid{
      display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;
    }
    #wealth-hub-slimshi .wh-card,
    #wealth-hub-slimshi .wh-supply{
      min-width:0;padding:12px 14px;border-radius:18px;
      background:#ffffff;box-shadow:0 8px 22px -12px rgba(20,42,64,.14);
      display:flex;flex-direction:column;gap:8px;align-items:stretch;
    }
    #wealth-hub-slimshi .wh-card-head{
      display:flex;flex-wrap:wrap;align-items:center;gap:8px;
    }
    #wealth-hub-slimshi .wh-ico{
      width:32px;height:32px;flex:0 0 auto;border-radius:10px;
      display:grid;place-items:center;font-size:18px;
      background:var(--apricot-soft,#fdf0e2);
    }
    #wealth-hub-slimshi .wh-card h4{
      margin:0;font-size:14.5px;font-weight:700;line-height:1.3;flex:1 1 140px;
    }
    #wealth-hub-slimshi .wh-stars{color:#b5832e;letter-spacing:.04em;font-size:12px;white-space:nowrap;}
    #wealth-hub-slimshi .wh-how,
    #wealth-hub-slimshi .wh-lead,
    #wealth-hub-slimshi .wh-card h4,
    #wealth-hub-slimshi .wh-pack .wh-blurb{
      overflow-wrap:anywhere;word-break:break-word;
    }
    #wealth-hub-slimshi .wh-how{
      margin:0;font-size:12.5px;line-height:1.55;color:var(--ink-2,#244562);
    }
    #wealth-hub-slimshi .wh-badge{
      display:inline-flex;align-items:center;gap:4px;align-self:flex-start;
      min-height:24px;padding:2px 10px;border-radius:999px;
      background:var(--mint-soft,#e2f4ed);color:var(--mint-deep,#135847);
      font-size:11.5px;font-weight:650;
    }
    #wealth-hub-slimshi .wh-badge.muted{
      background:var(--sl-wash,#e5effa);color:var(--ink-3,#385b7a);
    }
    #wealth-hub-slimshi .wh-badge.warn{
      background:var(--warn-soft,#fbf0d6);color:var(--warn,#784808);
    }
    #wealth-hub-slimshi button,
    #wealth-hub-slimshi .btn{
      min-height:36px;flex:0 0 auto;
      white-space:normal;line-height:1.25;
    }
    #wealth-hub-slimshi .wh-acts{
      display:flex;flex-wrap:wrap;gap:8px;align-items:stretch;
    }
    #wealth-hub-slimshi .wh-acts .btn{flex:1 1 140px;}
    #wealth-hub-slimshi .wh-spot{
      display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;
      padding:10px 12px;border-radius:14px;background:var(--sl-paper-2,#f4f8fc);
    }
    #wealth-hub-slimshi .wh-spot b{font-size:13.5px;}
    #wealth-hub-slimshi .wh-spot span{font-size:12px;color:var(--ink-3,#385b7a);}
    #wealth-hub-slimshi .wh-empty{
      margin:0;padding:12px;border-radius:14px;background:var(--sl-wash,#e5effa);
      font-size:13px;color:var(--ink-2,#244562);line-height:1.5;
    }
    @media (max-width: 640px){
      #wealth-hub-slimshi .wh-banner,
      #wealth-hub-slimshi .wh-topups,
      #wealth-hub-slimshi .wh-grid{grid-template-columns:1fr;}
      #wealth-hub-slimshi .wh-tabs{border-radius:16px;}
      #wealth-hub-slimshi .wh-tab{flex:1 1 calc(50% - 6px);white-space:normal;}
    }
    @media (max-width: 420px), (max-height: 680px){
      #wealth-hub-slimshi.wh-paper{gap:8px;}
      #wealth-hub-slimshi h2.wh-title{font-size:22px;}
      #wealth-hub-slimshi .wh-banner{padding:8px;gap:6px;}
      #wealth-hub-slimshi .wh-stat{padding:8px 10px;}
      #wealth-hub-slimshi .wh-stat em{font-size:18px;}
      #wealth-hub-slimshi .wh-pack{padding:12px;}
      #wealth-hub-slimshi button,
      #wealth-hub-slimshi .btn{min-height:40px;}
    }
    @media (max-width: 360px){
      #wealth-hub-slimshi .wh-tab{flex-basis:100%;}
    }
  `;
  document.head.append(st);
}

function normalizeTab(initialTab) {
  const want = String(initialTab == null ? 'earn' : initialTab).toLowerCase();
  if (want === 'topup' || want === 'recharge' || want === 'shop') return 'topup';
  if (want === 'guide' || want === 'book') return 'earn';
  /* 'all' and default 'earn' both open the overview: recharge first, 9-way guide below. */
  if (want === 'earn' || want === 'all' || want === '') return 'all';
  return 'all';
}

export function openWealthHub({ ui, game, initialTab = 'earn' } = {}) {
  if (!ui || typeof ui.modal !== 'function' || typeof ui.h !== 'function') return;
  ensureWealthStyles();
  const h = ui.h;
  let tab = normalizeTab(initialTab);
  const focusTopup = String(initialTab || '').toLowerCase() === 'topup'
    || String(initialTab || '').toLowerCase() === 'recharge'
    || String(initialTab || '').toLowerCase() === 'shop';
  if (focusTopup) tab = 'topup';

  let coinEl = null;
  let pondEl = null;
  let deadEl = null;
  let deadBtnHost = null;
  let lastCoins = Number(profile.coins) || 0;
  let bodyHost = null;
  let tabSync = () => {};

  const refreshBanner = (animateCoins) => {
    const pond = pondValuation();
    const dead = deadValuation();
    const nextCoins = Number(profile.coins) || 0;
    if (coinEl) {
      if (animateCoins) rollNumber(coinEl, lastCoins, nextCoins);
      else coinEl.textContent = fmtCoins(nextCoins);
    }
    lastCoins = nextCoins;
    if (pondEl) pondEl.textContent = fmtCoins(pond.coins);
    if (deadEl) deadEl.textContent = fmtCoins(dead.coins);
    if (deadBtnHost) {
      deadBtnHost.innerHTML = '';
      if (dead.count > 0) {
        deadBtnHost.append(h('button', {
          type: 'button',
          class: 'btn seal',
          style: { minHeight: '30px', padding: '6px 10px', fontSize: '12.5px' },
          onclick: () => salvageAll()
        }, Z(`一键变卖 +¥${fmtCoins(dead.coins)}`, `Sell all +${fmtCoins(dead.coins)}`)));
      }
    }
  };

  const afterMoney = (opts = {}) => {
    save();
    pulseHud(ui);
    refreshBanner(!!opts.animate);
    if (typeof paintBody === 'function') paintBody();
  };

  function salvageAll() {
    const dead = deadValuation();
    if (!dead.count) {
      toast(ui, '暂无待回收死鱼。', 'No salvageable dead fish.', 'bad');
      return;
    }
    const r = sellDeadAll();
    playCoin();
    toast(ui,
      `已折价变卖 ${r.count} 尾冰鲜死鱼，获得 +${fmtCoins(r.coins)} 金币`,
      `Sold ${r.count} dead fish for +${fmtCoins(r.coins)} coins`);
    afterMoney({ animate: true });
  }

  function creditTopup(tp) {
    const coins = Number(tp && tp.coins) || 0;
    if (!coins) return;
    profile.coins = (Number(profile.coins) || 0) + coins;
    playCoin();
    toast(ui,
      `充值到账 +${fmtCoins(coins)} 金币！祝渔获满舱。`,
      `Top-up credited +${fmtCoins(coins)} coins!`);
    afterMoney({ animate: true });
  }

  function buyChumPack(pack) {
    const price = Number(pack.coins) || 0;
    const have = Number(profile.coins) || 0;
    if (have < price) {
      playWrong();
      tab = 'topup';
      tabSync();
      paintBody();
      toast(ui,
        `金币不足（差 ${fmtCoins(price - have)}）。点上方充值档位即可补足。`,
        `Need ${fmtCoins(price - have)} more coins — tap a top-up tier above.`,
        'bad');
      return;
    }
    profile.coins = have - price;
    profile.chum = (Number(profile.chum) || 0) + pack.n;
    playCoin();
    toast(ui,
      `已购入秘制窝料 ×${pack.n}（现有 ${profile.chum} 团）`,
      `Bought chum ×${pack.n} (now ${profile.chum})`);
    afterMoney({ animate: true });
  }

  function unlockBuySpot(spot) {
    if (!spot || !spot.lock || spot.lock.type !== 'buy') return;
    if (spotOpen(spot)) {
      toast(ui, '该钓场已经开通。', 'This swim is already unlocked.');
      return;
    }
    if (buySpot(spot)) {
      playCoin();
      toast(ui,
        `已买断【${spot.zh}】通行证！`,
        `Unlocked ${spot.en}!`);
      afterMoney({ animate: true });
    } else {
      playWrong();
      tab = 'topup';
      tabSync();
      paintBody();
      toast(ui,
        `金币不足，买断【${spot.zh}】需要 ${fmtCoins(spot.lock.price)}。请先充值。`,
        `Need ${fmtCoins(spot.lock.price)} to unlock ${spot.en}. Top up first.`,
        'bad');
    }
  }

  function go(close, fn) {
    playClick();
    close();
    try { if (typeof fn === 'function') fn(); } catch (_) { /* destination optional */ }
  }

  function paintBody() {
    if (!bodyHost) return;
    bodyHost.innerHTML = '';
    const showTop = tab === 'all' || tab === 'topup';
    const showEarn = tab === 'all' || tab === 'earn';
    if (showTop) bodyHost.append(renderTopup());
    if (showEarn) bodyHost.append(renderGuide());
  }

  function renderTopup() {
    const packs = (Array.isArray(TOPUPS) ? TOPUPS : []).map((tp) => {
      const meta = TOPUP_META[tp.yuan] || { tagZh: '金币补给', tagEn: 'Coin pack', blurbZh: '', blurbEn: '', hot: false, crown: false };
      return h('button', {
        type: 'button',
        class: `wh-pack${meta.hot ? ' hot' : ''}${meta.crown ? ' crown' : ''}`,
        onclick: () => creditTopup(tp)
      },
        meta.hot ? h('span', { class: 'wh-ribbon' }, Z('🔥 热门', '🔥 Hot')) : null,
        meta.crown ? h('span', { class: 'wh-ribbon gold' }, Z('👑 最超值', '👑 Best value')) : null,
        h('span', { class: 'wh-yuan' }, `¥${tp.yuan}`),
        h('span', { class: 'wh-gain' }, `+${fmtCoins(tp.coins)} ${Z('金币', 'coins')}`),
        h('span', { class: 'wh-tag' }, Z(meta.tagZh, meta.tagEn)),
        h('span', { class: 'wh-blurb' }, Z(meta.blurbZh, meta.blurbEn)));
    });

    const chumNow = Number(profile.chum) || 0;
    const chumCard = h('div', { class: 'wh-supply' },
      h('div', { class: 'wh-card-head' },
        h('span', { class: 'wh-ico' }, '🌾'),
        h('h4', {}, Z('秘制窝料直充包', 'Groundbait Direct Packs'))),
      h('p', { class: 'wh-how' }, Z(
        `当前剩余窝料 ${chumNow} 团。岸边打窝可聚鱼提口；金币不足时点上方充值档位即可补足。`,
        `Chum on hand: ${chumNow}. Use at the water to raise bite heat. Short on coins? Tap a top-up tier above.`
      )),
      h('div', { class: 'wh-acts' },
        ...CHUM_PACKS.map((pack) => h('button', {
          type: 'button',
          class: 'btn jade',
          onclick: () => buyChumPack(pack)
        }, Z(`买 ${pack.n} 团（${fmtCoins(pack.coins)} 金币）`, `Buy ×${pack.n} (${fmtCoins(pack.coins)} coins)`)))
      ));

    const locked = buyableSpots();
    const spotKids = locked.length
      ? locked.map((s) => h('div', { class: 'wh-spot' },
          h('div', {},
            h('b', {}, Z(s.zh, s.en)),
            h('span', {}, ` · ${fmtCoins(s.lock.price)} ${Z('金币买断', 'coins to unlock')}`)),
          h('button', {
            type: 'button',
            class: 'btn seal',
            onclick: () => unlockBuySpot(s)
          }, Z('一键买通', 'Unlock now'))))
      : [h('p', { class: 'wh-empty' }, Z(
          '付费钓场通行证均已开通。溪流 / 冰湖 / 海港随段位解锁，聚源山庄需大师位或 D0 通行证。',
          'All buy-in swims are unlocked. Stream / ice / harbour open with rank; the villa needs Master or the D0 pass.'
        ))];

    const passCard = h('div', { class: 'wh-supply' },
      h('div', { class: 'wh-card-head' },
        h('span', { class: 'wh-ico' }, '🎫'),
        h('h4', {}, Z('付费钓场通行证一键买通', 'Pay-to-unlock swim passes'))),
      h('p', { class: 'wh-how' }, Z(
        `扫描全图 lock.type = buy 的钓场（如 Surge 黑坑鱼塘）。无需退回大地图即可在此解锁。当前段位：${(RANKS[profile.rank] && RANKS[profile.rank].zh) || '—'}。`,
        `Every swim with lock.type = buy (e.g. Surge pond) can be unlocked here — no need to return to the map. Rank: ${(RANKS[profile.rank] && RANKS[profile.rank].en) || '—'}.`
      )),
      ...spotKids);

    const jumpCard = h('div', { class: 'wh-supply' },
      h('div', { class: 'wh-card-head' },
        h('span', { class: 'wh-ico' }, '🏪'),
        h('h4', {}, Z('旗舰装备店 & 萌宠领养', 'Flagship shop & pet adoption'))),
      h('p', { class: 'wh-how' }, Z(
        '渔具小铺可直购竿轮线饵；萌宠坊可金币领养守塘搭档。',
        'The armory sells rods, reels, lines and bait. The pet atelier adopts pond-side companions with coins.'
      )),
      h('div', { class: 'wh-acts' },
        h('button', {
          type: 'button',
          class: 'btn',
          onclick: () => go(closeRef, () => ui.armory && ui.armory('shop', 'all'))
        }, Z('前往渔具小铺 →', 'Open gear shop →')),
        h('button', {
          type: 'button',
          class: 'btn',
          onclick: () => go(closeRef, () => ui.openPetWardrobe && ui.openPetWardrobe())
        }, Z('打开萌宠坊 →', 'Open pet atelier →'))
      ));

    return h('section', { class: 'wh-top', id: 'wh-topup', 'data-wh-section': 'topup' },
      h('div', { class: 'wh-sec-h' },
        h('h3', {}, Z('💎 全游戏集中充值与快捷补给中心', '💎 Top-Up & Direct Supply Treasury')),
        h('span', {}, Z('官方四档金币 · 窝料 · 钓场通行证', 'Official coin tiers · chum · swim passes'))),
      h('div', { class: 'wh-topups' }, ...packs),
      h('div', { class: 'wh-grid' }, chumCard, passCard, jumpCard));
  }

  function earnCard(spec) {
    const badge = spec.badge
      ? h('span', { class: `wh-badge${spec.badgeTone ? ' ' + spec.badgeTone : ''}` }, spec.badge)
      : null;
    return h('article', { class: 'wh-card' },
      h('div', { class: 'wh-card-head' },
        h('span', { class: 'wh-ico' }, spec.icon),
        h('h4', {}, spec.title),
        h('span', { class: 'wh-stars' }, spec.stars)),
      h('p', { class: 'wh-how' }, spec.how),
      badge,
      h('div', { class: 'wh-acts' },
        h('button', {
          type: 'button',
          class: spec.primary ? 'btn seal' : 'btn',
          onclick: spec.run
        }, spec.cta)));
  }

  function renderGuide() {
    const pond = pondValuation();
    const dead = deadValuation();
    const quests = claimableQuests(ui);
    const bistro = pendingBistro(ui);
    const signed = !!(game && game.social && game.social.user);
    const cards = [
      earnCard({
        icon: '🐟',
        title: Z('现钓鲜鱼直售（最快现金流）', 'Sell the catch (fastest cash)'),
        stars: '★★★☆☆',
        how: Z(
          '起鱼后在鱼拓结算卡点「卖掉」，售价由鱼种稀有度 × 体重(kg) × Fida 品质分决定。前期推荐水库路亚钓大口黑鲈 / 翘嘴 / 鳜鱼；中后期前往海港远洋船钓蓝鳍金枪、旗鱼、黄条鰤，单尾巨物价值数千至上万金币！',
          'On the gyotaku slip, tap Sell. Price = rarity × weight (kg) × Fida quality. Early on, lure the reservoir for bass, culter and mandarin; later, boat the harbour for bluefin, sailfish and yellowtail worth thousands.'
        ),
        badge: Z('随时可钓', 'Ready to fish'),
        cta: Z('前往选点作钓 →', 'Pick a swim →'),
        run: () => go(closeRef, () => ui.map && ui.map())
      }),
      earnCard({
        icon: '🏮',
        title: Z('深夜渔庄名菜经营（最高溢价印钞机）', 'Night Bistro dishes (highest markup)'),
        stars: '★★★★★',
        how: Z(
          '把钓到的好鱼送进「深夜渔庄」后厨做成 13 道招牌大菜卖给食客，菜品营收比直接卖生鱼高出数倍！精准匹配食客口味还能拿高额小费与口碑加成。',
          'Send keepers to the Night Bistro kitchen. Thirteen signature plates pay several times raw-fish price; matching a guest’s taste adds tips and reputation.'
        ),
        badge: bistro > 0 ? Z(`待领奖励 ×${bistro}`, `${bistro} reward(s) waiting`) : Z('后厨营业中', 'Kitchen open'),
        badgeTone: bistro > 0 ? '' : 'muted',
        primary: bistro > 0,
        cta: Z('打开深夜渔庄 →', 'Open Night Bistro →'),
        run: () => go(closeRef, () => {
          if (ui.openIzakaya) ui.openIzakaya();
          else if (ui.izakaya && ui.izakaya.open) ui.izakaya.open();
        })
      }),
      earnCard({
        icon: '🏡',
        title: Z('私家鱼塘喂肥溢价出售（复利增值）', 'Pond fattening (compound growth)'),
        stars: '★★★★☆',
        how: Z(
          '大鱼先点「养进鱼塘」，在鱼塘面板消耗窝料点「喂食」（每次体重 +2%、品质 +1），把高价值鱼种养肥后再点鱼塘里的「💰 卖掉」，享受体重复利溢价！',
          'Keep a prize on the weigh slip, then Feed in the pond (each chum: +2% weight, +1 quality). Sell from the pond panel once it has bulked up.'
        ),
        badge: pond.count
          ? Z(`塘内活鱼 ${pond.count} 尾 · 估值 ${fmtCoins(pond.coins)}`, `${pond.count} live · ${fmtCoins(pond.coins)} value`)
          : Z('鱼塘尚空，先去留养一条', 'Pond empty — keep a catch first'),
        badgeTone: pond.count ? '' : 'muted',
        cta: Z('打开私家鱼塘 →', 'Open courtyard pond →'),
        run: () => go(closeRef, () => ui.aquarium && ui.aquarium())
      }),
      earnCard({
        icon: '🍽️',
        title: Z('庭院家宴设宴 & 食神赏金（名利双收）', 'Courtyard banquet & gourmet bounty'),
        stars: '★★★★☆',
        how: Z(
          '下厨烹制名菜后选择「摆上自家鱼塘设宴」（或在社交鱼塘备待客鲜鱼羹），当场领取一笔丰厚「好客礼金」并获 20 分钟垂钓增益；好友来品尝还能互涨亲密度与大鱼率！',
          'After cooking, host on your pond banquet table for a hospitality purse plus a 20-minute angling buff. Friends who taste it raise kinship and big-fish odds.'
        ),
        badge: Z('鱼塘设宴入口', 'Banquet from the pond'),
        badgeTone: 'muted',
        cta: Z('前往鱼塘设宴 →', 'Host a banquet →'),
        run: () => go(closeRef, () => ui.aquarium && ui.aquarium())
      }),
      earnCard({
        icon: '🕵️',
        title: Z('鱼塘大厅串门偷鱼 & 炸鱼分成（刺激掠夺）', 'Visit ponds: net-steal & blast split'),
        stars: '★★★★★',
        how: Z(
          '点击左上角社交入口进入在线钓友的露天鱼塘（避开巡逻守塘萌宠与室内巨缸保护鱼），用手抄网稳准狠捞走未保护大鱼归入自己鱼塘（可卖钱可下厨）；或投掷「雷管」炸翻大鱼，当场分走 45% 鲜鱼金币！',
          'From the social door, visit a friend’s outdoor pond. Net unguarded fish into yours (sell or cook), or throw dynamite and take 45% of the blast coins — indoor tank fish and pet-guarded stock are protected.'
        ),
        badge: signed ? Z('已登录 · 可串门', 'Signed in · ponds open') : Z('登录后可串门邻里鱼塘', 'Sign in to visit neighbor ponds'),
        badgeTone: signed ? '' : 'warn',
        cta: Z('去邻里鱼塘串门 →', 'Visit neighbor ponds →'),
        run: () => go(closeRef, () => {
          if (game && game.social && typeof game.social.open === 'function') game.social.open('ponds');
          else if (ui.aquarium) ui.aquarium();
        })
      }),
      earnCard({
        icon: '📜',
        title: Z('悬赏任务委托（稳定高额赏金）', 'Bounty quests (steady purses)'),
        stars: '★★★★☆',
        how: Z(
          '随时查看右侧「任务/赛」，按要求钓获指定鱼种、重量或使用特定钓法，完成后直接点击领取大笔赏金与段位经验！',
          'Open Quests on the right rail. Catch the listed species, weight or method, then claim coin bounties and rank XP.'
        ),
        badge: quests > 0 ? Z(`待领赏金任务 ×${quests}`, `${quests} ready to claim`) : Z('今日任务进行中', 'Daily quests in progress'),
        badgeTone: quests > 0 ? '' : 'muted',
        primary: quests > 0,
        cta: Z('查看/领任务赏金 →', 'Open quest bounties →'),
        run: () => go(closeRef, () => ui.meta && ui.meta.open && ui.meta.open())
      }),
      earnCard({
        icon: '🏆',
        title: Z('限时锦标钓赛（冲榜赢大奖）', 'Timed tournaments (leaderboard purses)'),
        stars: '★★★★★',
        how: Z(
          '报名参加限时垂钓锦标赛，在规定时间内冲击单尾最大或总重榜首，结算时赢取丰厚赛事奖金池！',
          'Enter a timed championship. Chase biggest-fish or total-weight, then collect the prize pool at settle.'
        ),
        badge: Z('赛事入口在任务/赛', 'Enter from Quests / Tourney'),
        badgeTone: 'muted',
        cta: Z('前往参加钓赛 →', 'Join a tournament →'),
        run: () => go(closeRef, () => {
          if (!ui.meta) return;
          if (ui.meta.tour && ui.meta.open) ui.meta.open();
          else if (typeof ui.meta.tourList === 'function') ui.meta.tourList();
          else if (ui.meta.open) ui.meta.open();
        })
      }),
      earnCard({
        icon: '🔍',
        title: Z('质检审单台（零成本破产回血外快）', 'Review desk (zero-cost recovery)'),
        stars: '★★★☆☆',
        how: Z(
          '完全零成本、不耗鱼饵！打开右侧「质检」审阅评定卡片（判断合格 / 打回），每答对一单立得金币外快，哪怕金币花光也能随时东山再起！',
          'No bait, no risk. Open Review, pass or bounce each card, and earn coins per correct call — a clean restart if the purse is empty.'
        ),
        badge: Z('零成本外快', 'Free side income'),
        cta: Z('去质检赚外快 →', 'Review for coins →'),
        run: () => go(closeRef, () => ui.review && ui.review())
      }),
      earnCard({
        icon: '♻️',
        title: Z('翻肚死鱼与残骸变现（变废为宝）', 'Salvage dead fish (waste to coins)'),
        stars: '★★☆☆☆',
        how: Z(
          '遛鱼切线翻肚或被炸的死鱼残骸千万别扔，可在结算卡或鱼塘底部「一键全卖死鱼」折价换回金币，或剁制 +40% 强效重窝钓大鱼！',
          'Never bin a belly-up or blasted carcass. Sell-all from the pond for salvage coins, or grind them into +40% heavy chum.'
        ),
        badge: dead.count
          ? Z(`待回收 ${dead.count} 尾 · ${fmtCoins(dead.coins)} 金币`, `${dead.count} salvageable · ${fmtCoins(dead.coins)}`)
          : Z('暂无死鱼残骸', 'No carcasses waiting'),
        badgeTone: dead.count ? 'warn' : 'muted',
        primary: dead.count > 0,
        cta: dead.count > 0
          ? Z(`一键变卖 +¥${fmtCoins(dead.coins)}`, `Sell all +${fmtCoins(dead.coins)}`)
          : Z('查看鱼塘死鱼栏 →', 'Open pond salvage →'),
        run: () => {
          if (dead.count > 0) salvageAll();
          else go(closeRef, () => ui.aquarium && ui.aquarium());
        }
      })
    ];

    return h('section', { class: 'wh-earn', id: 'wh-earn', 'data-wh-section': 'earn' },
      h('div', { class: 'wh-sec-h' },
        h('h3', {}, Z('📖 Fida 致富宝典 · 9 大赚钱方法', '📖 Fida Wealth Almanac · 9 coin paths')),
        h('span', {}, Z('攻略 + 实时状态 + 一键直达', 'Guide + live status + jump'))),
      h('div', { class: 'wh-grid' }, ...cards));
  }

  let closeRef = () => {};

  ui.modal((paper, close) => {
    closeRef = close;
    paper.id = 'wealth-hub-slimshi';
    paper.classList.add('wh-paper');
    paper.style.width = 'min(880px, 100%)';

    const pond0 = pondValuation();
    const dead0 = deadValuation();
    lastCoins = Number(profile.coins) || 0;

    coinEl = h('em', {}, fmtCoins(lastCoins));
    pondEl = h('em', {}, fmtCoins(pond0.coins));
    deadEl = h('em', {}, fmtCoins(dead0.coins));
    deadBtnHost = h('div', { class: 'wh-inline' });

    const banner = h('div', { class: 'wh-banner' },
      h('div', { class: 'wh-stat' },
        h('b', {}, Z('🪙 当前金币', '🪙 Coin balance')),
        coinEl,
        h('small', {}, Z('充值或变卖后即时到账', 'Updates on top-up or salvage'))),
      h('div', { class: 'wh-stat' },
        h('b', {}, Z('🏡 鱼塘存鱼估值', '🏡 Pond liquid assets')),
        pondEl,
        h('small', {}, pond0.count
          ? Z(`${pond0.count} 尾活鱼可喂肥再卖`, `${pond0.count} live fish, fatten then sell`)
          : Z('塘内暂无活鱼', 'No live fish in the pond'))),
      h('div', { class: 'wh-stat' },
        h('b', {}, Z('♻️ 待回收死鱼', '♻️ Salvageable dead fish')),
        deadEl,
        deadBtnHost));

    const tabAll = h('button', { type: 'button', class: 'wh-tab', 'data-tab': 'all' }, Z('🌟 全部总览', '🌟 Overview'));
    const tabEarn = h('button', { type: 'button', class: 'wh-tab', 'data-tab': 'earn' }, Z('📖 9大赚钱攻略', '📖 9 earning paths'));
    const tabTop = h('button', { type: 'button', class: 'wh-tab', 'data-tab': 'topup' }, Z('💎 充值与补给中心', '💎 Top-up & supply'));
    const tabs = h('div', { class: 'wh-tabs', role: 'tablist' }, tabAll, tabEarn, tabTop);

    const syncTabs = () => {
      for (const btn of [tabAll, tabEarn, tabTop]) {
        btn.classList.toggle('on', btn.getAttribute('data-tab') === tab);
      }
    };
    tabSync = syncTabs;
    const onTab = (next) => {
      playClick();
      tab = next;
      syncTabs();
      paintBody();
      if (next === 'topup') {
        const el = paper.querySelector('#wh-topup');
        if (el && el.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }
    };
    tabAll.addEventListener('click', () => onTab('all'));
    tabEarn.addEventListener('click', () => onTab('earn'));
    tabTop.addEventListener('click', () => onTab('topup'));

    bodyHost = h('div', { class: 'wh-body', 'data-wheel-scroll': '' });
    bodyHost.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    paper.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

    paper.append(
      h('p', { class: 'wh-kicker' }, 'FIDA WEALTH HUB'),
      h('div', { class: 'wh-title-row' },
        h('span', { class: 'wh-title-ico', html: WEALTH_ICON_SVG, 'aria-hidden': 'true' }),
        h('h2', { class: 'wh-title' }, Z('赚钱与充值中心', 'Earn & Top-Up'))),
      h('p', { class: 'wh-lead' }, Z(
        '九条生财之路与官方金币补给，一站直达。右侧图标亮金点时，表示有待领赏金或可回收死鱼。',
        'Nine coin paths and official top-ups in one place. A gold dot on the rail means bounties or salvage are waiting.'
      )),
      banner,
      tabs,
      bodyHost
    );

    syncTabs();
    refreshBanner(false);
    paintBody();

    if (focusTopup) {
      const el = paper.querySelector('#wh-topup');
      if (el && el.scrollIntoView) {
        setTimeout(() => el.scrollIntoView({ block: 'start', behavior: 'smooth' }), 40);
      }
    }
  }, { wide: true });
}
