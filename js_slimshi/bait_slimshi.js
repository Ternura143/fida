/* Live baitfish and prawns: catching, keeping in the aerated bucket, and fishing them.
   Includes the bubbling aerated bucket widget shared between the tackle workbench and
   standalone bait panels, plus rod-loss water animations. */

import * as THREE from 'three';
import './slimui_slimshi.js';
import { springPop } from './slimui_slimshi.js';
import { bus, clamp } from './core_slimshi.js';
import { sfx } from './audio_slimshi.js';
import { SPECIES, BAITFISH, ROD_POWERS, MODES, rodPowerNear, MARKET } from './content_slimshi.js';
import {
  profile, save, isDev, selfHook, selfHookChance,
  bucketLife, bucketCount, bucketAdd, bucketTake, bucketStir, recordMarket
} from './profile_slimshi.js';
import { buyRod, setGear, rodRatingFor } from './gear_slimshi.js';

const zh = () => profile.settings.lang !== 'en';
const name = (id) => { const s = SPECIES[id]; return s ? (zh() ? s.zh : s.en) : id; };
const fmt = (n) => Math.round(n || 0).toLocaleString(zh() ? 'zh-CN' : 'en-US');

export const baitBucket = {
  list() {
    const rows = [];
    for (const id of Object.keys(profile.baitBucket || {})) {
      const n = bucketCount(id);
      if (n > 0) rows.push({ id, n, life: bucketLife(id) });
    }
    return rows.sort((a, b) => b.n - a.n);
  },
  count: (id) => bucketCount(id),
  total() { return this.list().reduce((a, b) => a + b.n, 0); },
  add: (id, n = 1) => {
    const k = bucketAdd(id, n);
    if (k && sfx.bucketSplash) sfx.bucketSplash(Math.min(1, 0.35 + 0.08 * k), 0.35);
    return k;
  },
  take: (id) => bucketTake(id),
  stir: () => bucketStir(),
  asBait(c) {
    if (!c || !BAITFISH[c.id]) return false;
    return c.lengthCm <= (BAITFISH[c.id] || {}).maxCm;
  }
};

export function hookLiveBait(id) {
  if (!id) {
    profile.liveBait = null;
    save();
    bus.emit('bucket-changed');
    return true;
  }
  if (baitBucket.count(id) < 1) return false;
  profile.liveBait = id;
  save();
  bus.emit('bucket-changed');
  return true;
}

export function liveBaitPull(baitId, fishId) {
  const b = BAITFISH[baitId];
  if (!b) return undefined;
  const e = b.eats[fishId];
  return e == null ? null : e;
}

export function takeLiveBait(mode) {
  const rows = baitBucket.list().filter((r) => {
    const w = (BAITFISH[r.id] || {}).water;
    return w === 'both' || w === (mode === 'sea' ? 'sea' : 'fresh');
  });
  const r = rows[0];
  if (!r || r.n < 1) return null;
  if (!baitBucket.take(r.id)) return null;
  const sp = SPECIES[r.id];
  const L = sp ? Math.max(sp.len[0], (sp.len[0] + sp.len[1]) * 0.35) : 12;
  return {
    kind: 'fish',
    id: r.id,
    look: sp ? sp.look : r.id,
    q: 50,
    lengthCm: Math.round(L * 10) / 10,
    weightKg: sp ? Math.round((sp.a * Math.pow(L, sp.b)) / 10) / 100 : 0.05,
    rarity: sp ? sp.rarity : 0,
    power: sp ? sp.power : 0.2,
    run: sp ? sp.run : 0.3,
    jump: 0,
    at: Date.now()
  };
}

export function hasLiveBait(mode) {
  return baitBucket.list().some((r) => {
    const w = (BAITFISH[r.id] || {}).water;
    return r.n > 0 && (w === 'both' || w === (mode === 'sea' ? 'sea' : 'fresh'));
  });
}

export function learn(fishId, baitId) {
  if (!fishId || !baitId || !BAITFISH[baitId]) return;
  profile.learned = profile.learned || {};
  const l = profile.learned[baitId] || [];
  if (!l.includes(fishId)) {
    l.push(fishId);
    profile.learned[baitId] = l;
    save();
  }
}

export function knownEats(baitId) { return (profile.learned || {})[baitId] || []; }
export function knownBaits(fishId) {
  const out = [];
  for (const [b, l] of Object.entries(profile.learned || {})) if (l.includes(fishId)) out.push(b);
  return out;
}
export function designedEats(baitId) {
  return Object.entries((BAITFISH[baitId] || {}).eats || {}).sort((a, b) => b[1] - a[1]);
}

export function dexBaits(fishId, h) {
  const sp = SPECIES[fishId];
  if (!sp) return null;
  if (!(profile.dex || {})[fishId]) return null;
  const learned = Object.entries(BAITFISH).filter(([b]) => knownEats(b).includes(fishId)).map(([b]) => b);
  const designed = Object.entries(BAITFISH).filter(([, b]) => (b.eats[fishId] || 0) >= 1).map(([b]) => b);
  const asBait = BAITFISH[fishId] ? designedEats(fishId).slice(0, 3).map(([f]) => f) : [];
  if (!designed.length && !asBait.length) return null;
  const nm = (id) => (SPECIES[id] ? (zh() ? SPECIES[id].zh : SPECIES[id].en) : id);
  return h('div', { class: 's dex-baits' },
    designed.length ? h('span', { class: 'lbl' }, zh() ? '吃它的活饵' : 'Live bait it takes') : null,
    ...learned.map((b) => h('span', { class: 'known' }, nm(b))),
    ...designed.filter((b) => !learned.includes(b)).slice(0, 3).map(() => h('span', { class: 'unk' }, '？')),
    asBait.length ? h('span', { class: 'lbl as' }, zh() ? '它做饵引' : 'As bait, brings') : null,
    ...asBait.map((f) => h('span', { class: knownEats(fishId).includes(f) ? 'known' : 'unk' }, nm(f))));
}

/* ---------- Bubbling Aerated Live-Bait Bucket Widget ---------- */

function ensureBucketStyles() {
  if (typeof document === 'undefined' || document.getElementById('fida-bait-bucket-styles')) return;
  const st = document.createElement('style');
  st.id = 'fida-bait-bucket-styles';
  st.textContent = `
    @keyframes lbBubbleRise {
      0%   { transform: translateY(0) scale(.75); opacity: 0; }
      18%  { opacity: .88; }
      82%  { opacity: .72; }
      100% { transform: translateY(-48px) scale(1.18); opacity: 0; }
    }
    @keyframes lbFishSwim {
      0%, 100% { transform: translateX(-3px) translateY(0); }
      50%      { transform: translateX(4px) translateY(-2px); }
    }
    @keyframes lbPumpHum {
      0%, 100% { transform: translateY(0); }
      50%      { transform: translateY(-.8px); }
    }
    .lb-box {
      border-radius: 20px;
      background: linear-gradient(155deg, var(--sky-soft) 0%, #ffffff 56%, var(--mint-soft) 100%);
      padding: 16px 18px;
      box-shadow: var(--sl-shadow-1);
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .lb-top {
      display: grid;
      grid-template-columns: 132px minmax(0, 1fr);
      gap: 16px;
      align-items: center;
    }
    @media (max-width: 620px) {
      .lb-top { grid-template-columns: 1fr; justify-items: center; text-align: center; }
    }
    .lb-svg-wrap {
      width: 132px;
      height: 124px;
      border-radius: 18px;
      background: #ffffff;
      box-shadow: 0 6px 18px -10px rgba(29, 58, 80, .16);
      display: grid;
      place-items: center;
      position: relative;
    }
    .lb-svg-wrap svg { width: 120px; height: 114px; display: block; overflow: visible; }
    .lb-bub { animation: lbBubbleRise 2.1s ease-in infinite; transform-box: fill-box; transform-origin: center; }
    .lb-bub.b2 { animation-delay: .55s; animation-duration: 2.4s; }
    .lb-bub.b3 { animation-delay: 1.1s; animation-duration: 1.9s; }
    .lb-bub.b4 { animation-delay: 1.55s; animation-duration: 2.25s; }
    .lb-svg-wrap.paused .lb-bub { animation: none; opacity: 0; }
    .lb-pump-body { animation: lbPumpHum .42s ease-in-out infinite; }
    .lb-svg-wrap.paused .lb-pump-body { animation: none; }
    .lb-swimmer { animation: lbFishSwim 2.8s ease-in-out infinite; }
    .lb-swimmer.s2 { animation-delay: .9s; animation-duration: 3.3s; }

    .lb-info { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
    .lb-title-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .lb-title-row h4 { margin: 0; font-size: 16px; font-weight: 650; color: var(--sl-ink); display: inline-flex; align-items: center; gap: 7px; }
    .lb-count-pill {
      font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 999px;
      background: var(--mint-soft); color: var(--mint-deep); font-variant-numeric: tabular-nums;
    }
    .lb-pump-switch {
      display: inline-flex; align-items: center; gap: 8px; padding: 5px 12px 5px 8px;
      border-radius: 999px; border: 0; cursor: pointer; font-family: var(--sl-ui-font);
      font-size: 12.5px; font-weight: 600;
      background: var(--mint-soft); color: var(--mint-deep);
      transition: transform .24s var(--sl-spring), background-color .2s var(--sl-ease), color .2s var(--sl-ease);
    }
    .lb-pump-switch.off {
      background: var(--apricot-soft); color: var(--apricot-deep);
    }
    .lb-pump-switch:hover { transform: translateY(-1.5px); }
    .lb-pump-knob {
      width: 28px; height: 16px; border-radius: 999px; background: var(--mint);
      position: relative; transition: background-color .2s var(--sl-ease);
    }
    .lb-pump-switch.off .lb-pump-knob { background: var(--apricot); }
    .lb-pump-knob::after {
      content: ''; position: absolute; top: 2px; left: 14px; width: 12px; height: 12px;
      border-radius: 50%; background: #ffffff; box-shadow: 0 1px 3px rgba(29, 58, 80, .24);
      transition: left .22s var(--sl-spring);
    }
    .lb-pump-switch.off .lb-pump-knob::after { left: 2px; }

    .lb-vigor-row {
      display: grid; grid-template-columns: auto minmax(90px, 1fr) auto; gap: 10px; align-items: center;
      font-size: 12.5px; color: var(--sl-ink-2);
    }
    .lb-vigor-num { font-weight: 650; color: var(--mint-deep); font-variant-numeric: tabular-nums; min-width: 3.2em; text-align: right; }
    .lb-vigor-num.low { color: var(--apricot-deep); }

    .lb-quick-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .lb-qbtn {
      border: 0; border-radius: 999px; padding: 6px 13px; font-family: var(--sl-ui-font);
      font-size: 12.5px; font-weight: 600; cursor: pointer;
      background: #ffffff; color: var(--sl-accent);
      box-shadow: 0 2px 8px -3px rgba(29, 58, 80, .16);
      transition: transform .24s var(--sl-spring), background-color .18s var(--sl-ease), box-shadow .2s var(--sl-ease);
    }
    .lb-qbtn:hover { background: var(--sl-accent-soft); transform: translateY(-1.5px); box-shadow: 0 6px 14px -6px var(--sl-glow); }
    .lb-qbtn.mint { background: var(--mint-soft); color: var(--mint-deep); }
    .lb-qbtn.mint:hover { background: var(--mint); color: #165e4c; }
    .lb-qbtn.warm { background: var(--apricot-soft); color: var(--apricot-deep); }
    .lb-qbtn.warm:hover { background: var(--apricot); }

    .lb-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(215px, 1fr)); gap: 10px;
    }
    .lb-card {
      border-radius: 15px; background: #ffffff; padding: 12px 14px;
      box-shadow: 0 2px 10px -4px rgba(29, 58, 80, .12);
      display: flex; flex-direction: column; gap: 7px;
      transition: transform .26s var(--sl-spring), box-shadow .24s var(--sl-ease), background-color .2s var(--sl-ease);
    }
    .lb-card:hover { transform: translateY(-2.5px); box-shadow: var(--sl-shadow-2); }
    .lb-card.on { background: color-mix(in srgb, var(--mint-soft) 72%, #ffffff); }
    .lb-card-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
    .lb-card-head b { font-size: 14.5px; color: var(--sl-ink); }
    .lb-tag {
      font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 999px;
      background: var(--sky-soft); color: var(--sky-deep);
    }
    .lb-tag.on { background: var(--mint-soft); color: var(--mint-deep); }
    .lb-empty {
      border-radius: 14px; background: rgba(255, 255, 255, .78); padding: 14px 16px;
      color: var(--sl-ink-2); font-size: 13px; line-height: 1.55;
    }
  `;
  document.head.appendChild(st);
}

export function isAeratorOn() {
  profile.settings = profile.settings || {};
  return profile.settings.aeratorOn !== false;
}

export function setAeratorOn(v) {
  profile.settings = profile.settings || {};
  profile.settings.aeratorOn = !!v;
  if (v) baitBucket.stir();
  save();
}

function buildBucketSvg(totalCount, pumpOn) {
  const hasFish = totalCount > 0;
  return `
    <svg viewBox="0 0 120 114" aria-hidden="true">
      <defs>
        <linearGradient id="lbWaterGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#c9e8fb"/>
          <stop offset="100%" stop-color="#8fd2f0"/>
        </linearGradient>
      </defs>
      <!-- Handle -->
      <path d="M24 30 C 26 8, 94 8, 96 30" fill="none" stroke="#8cbde8" stroke-width="3" stroke-linecap="round"/>
      <!-- Bucket body -->
      <path d="M22 28 L98 28 L90 100 C 89 105, 84 108, 78 108 L42 108 C 36 108, 31 105, 30 100 Z" fill="#f3f9fe" stroke="#9ac7ec" stroke-width="2.2"/>
      <!-- Water fill -->
      <path d="M25.5 46 Q 44 43, 60 46 T 94.5 46 L89 99 C 88.3 103, 84 105, 78 105 L42 105 C 36 105, 31.7 103, 31 99 Z" fill="url(#lbWaterGrad)"/>
      <!-- Rim -->
      <rect x="18" y="24" width="84" height="7" rx="3.5" fill="#b7d9f4"/>
      <!-- Clip-on aerator pump & air tube -->
      <g class="lb-pump-body">
        <rect x="88" y="18" width="18" height="22" rx="5" fill="${pumpOn ? '#6fcfa8' : '#f6cfa8'}"/>
        <circle cx="97" cy="26" r="2.6" fill="#ffffff"/>
      </g>
      <path d="M94 40 C 86 58, 78 78, 66 96" fill="none" stroke="#ffffff" stroke-width="2" stroke-dasharray="3 2" opacity=".85"/>
      <!-- Airstone -->
      <ellipse cx="62" cy="97" rx="8" ry="3.6" fill="#5a9bc8"/>
      <!-- Rising bubbles -->
      <circle class="lb-bub b1" cx="58" cy="90" r="2.8" fill="#ffffff" opacity=".85"/>
      <circle class="lb-bub b2" cx="65" cy="86" r="3.6" fill="#ffffff" opacity=".85"/>
      <circle class="lb-bub b3" cx="54" cy="82" r="2.2" fill="#ffffff" opacity=".85"/>
      <circle class="lb-bub b4" cx="62" cy="78" r="3.1" fill="#ffffff" opacity=".85"/>
      ${hasFish ? `
      <g class="lb-swimmer">
        <path d="M39 73 C 45 68, 54 68, 59 73 C 54 78, 45 78, 39 73 Z" fill="#f29d52"/>
        <polygon points="39,73 33,69 34,77" fill="#f29d52"/>
        <circle cx="54.5" cy="72" r="1.2" fill="#1d3a50"/>
      </g>
      ${totalCount > 3 ? `
      <g class="lb-swimmer s2">
        <path d="M78 63 C 73 59, 66 59, 62 63 C 66 67, 73 67, 78 63 Z" fill="#3a89be"/>
        <polygon points="78,63 83,60 82,66" fill="#3a89be"/>
        <circle cx="65.5" cy="62.2" r="1.1" fill="#1d3a50"/>
      </g>` : ''}
      ` : ''}
    </svg>
  `;
}

export function renderLiveBucketWidget(ui, {
  targetMode = 'tai',
  onChanged = null,
  onOpenShop = null
} = {}) {
  ensureBucketStyles();
  const h = ui.h;
  const Z = (a, b) => (zh() ? a : b);
  const rows = baitBucket.list();
  const total = rows.reduce((s, r) => s + r.n, 0);
  const pumpOn = isAeratorOn();
  const avgLife = rows.length
    ? Math.round((rows.reduce((s, r) => s + r.life, 0) / rows.length) * 100)
    : 100;
  const activeLive = profile.liveBait;

  const quickPackIds = targetMode === 'sea'
    ? ['prawn', 'horsemackerel', 'sardine']
    : ['prawn', 'loach'];

  const buyQuickPack = (id, btnEl) => {
    const spec = BAITFISH[id];
    if (!spec) return;
    if (!isDev && (profile.coins || 0) < spec.price) {
      sfx.wrong && sfx.wrong();
      ui.toast && ui.toast(Z('金币不够啦，可以先卖两条鱼或点右上角领经费。', 'Not enough coins.'));
      return;
    }
    if (!isDev) profile.coins -= spec.price;
    baitBucket.add(id, spec.pack);
    if (spec.water === 'both' || (targetMode === 'sea' ? spec.water === 'sea' : spec.water === 'fresh')) {
      hookLiveBait(id);
    } else {
      save();
    }
    sfx.coin && sfx.coin();
    springPop(btnEl, 0.92, 1.06);
    ui.toast && ui.toast(Z(`咕噜咕噜～ ${spec.pack} 尾${name(id)}已入桶增氧并挂好！`, `Added ${spec.pack} ${name(id)} into the bucket.`));
    if (ui.refresh) ui.refresh();
    if (onChanged) onChanged();
  };

  const box = h('div', { class: 'lb-box' });
  const svgWrap = h('div', {
    class: `lb-svg-wrap ${pumpOn ? '' : 'paused'}`,
    html: buildBucketSvg(total, pumpOn)
  });

  const pumpBtn = h('button', {
    type: 'button',
    class: `lb-pump-switch ${pumpOn ? '' : 'off'}`,
    onclick: () => {
      sfx.click && sfx.click();
      const next = !isAeratorOn();
      setAeratorOn(next);
      if (next && sfx.bucketSplash) sfx.bucketSplash(0.45, 0.3);
      springPop(svgWrap, 0.94, 1.05);
      if (onChanged) onChanged();
    }
  },
    h('span', { class: 'lb-pump-knob' }),
    h('span', {}, pumpOn ? Z('🫧 增氧泵咕噜工作中', '🫧 Aerator bubbling') : Z('⏸ 增氧泵已暂停', '⏸ Aerator paused'))
  );

  const quickBar = h('div', { class: 'lb-quick-row' },
    rows.length > 0 ? h('button', {
      type: 'button',
      class: 'lb-qbtn mint',
      onclick: (e) => {
        sfx.click && sfx.click();
        baitBucket.stir();
        if (sfx.bucketSplash) sfx.bucketSplash(0.5, 0.35);
        springPop(e.currentTarget, 0.92, 1.06);
        ui.toast && ui.toast(Z('换上清凉新水，整桶活饵精神满满！', 'Fresh water in: vigor back to 100%!'));
        if (onChanged) onChanged();
      }
    }, Z('💧 免费换水满血', '💧 Fresh water (free)')) : null,

    ...quickPackIds.map((qid) => {
      const spec = BAITFISH[qid];
      if (!spec) return null;
      const ico = qid === 'prawn' ? '🦐' : '🐟';
      const priceTxt = isDev ? Z('免费', 'Free') : `${fmt(spec.price)}${Z('币', 'c')}`;
      return h('button', {
        type: 'button',
        class: 'lb-qbtn warm',
        onclick: (e) => buyQuickPack(qid, e.currentTarget)
      }, `${ico} ${Z(`一键补${name(qid)}`, `Add ${name(qid)}`)} +${spec.pack} (${priceTxt})`);
    }),

    activeLive ? h('button', {
      type: 'button',
      class: 'lb-qbtn',
      onclick: () => {
        sfx.click && sfx.click();
        hookLiveBait(null);
        if (onChanged) onChanged();
      }
    }, Z('摘下活饵改用面饵', 'Switch to regular bait')) : null
  );

  box.append(
    h('div', { class: 'lb-top' },
      svgWrap,
      h('div', { class: 'lb-info' },
        h('div', { class: 'lb-title-row' },
          h('h4', {},
            Z('🪣 随身活饵增氧桶', '🪣 Aerated Live-Bait Bucket'),
            h('span', { class: 'lb-count-pill' }, Z(`共 ${total} 尾鲜活`, `${total} live`))
          ),
          pumpBtn
        ),
        h('div', { class: 'lb-vigor-row' },
          h('span', {}, Z('桶内鲜活度', 'Bucket vigor')),
          h('div', { class: 'sl-meter' },
            h('i', { class: avgLife < 40 ? 'apricot' : 'mint', style: { '--p': String(avgLife) } })
          ),
          h('span', { class: `lb-vigor-num ${avgLife < 40 ? 'low' : ''}` }, `${avgLife}%`)
        ),
        h('div', { style: { fontSize: '12.5px', color: 'var(--sl-ink-2)', lineHeight: '1.5' } },
          Z('大鱼最馋会扭动的活饵：活虾淡海通杀，活泥鳅专钓黑鱼大鲶鱼；没鱼咬钩不扣数量。',
            'Predators love wiggling live bait: prawns work in fresh and salt water; unused casts cost nothing.')
        ),
        quickBar
      )
    )
  );

  if (!rows.length) {
    box.append(
      h('div', { class: 'lb-empty' },
        Z('桶里现在空空的～ 点上面「一键补虾 / 补泥鳅」马上装一袋鲜活入桶，或者换上六本串钩去水边自己钓小鱼养进来。',
          'Bucket is empty right now. Tap a quick-fill button above or fish a 6-hook sabiki rig to catch your own baitfish.'),
        onOpenShop ? h('div', { style: { marginTop: '8px' } },
          h('button', { type: 'button', class: 'lb-qbtn', onclick: onOpenShop }, Z('看看全部 8 种活饵与海鲜 →', 'Browse all 8 live baits →'))
        ) : null
      )
    );
  } else {
    box.append(
      h('div', { class: 'lb-grid' }, rows.map((r) => {
        const on = activeLive === r.id;
        const bDef = BAITFISH[r.id] || {};
        const wTag = bDef.water === 'sea' ? Z('海钓活饵', 'Saltwater') : bDef.water === 'both' ? Z('淡海通用', 'Fresh & Sea') : Z('淡水活饵', 'Freshwater');
        const targets = (knownEats(r.id).length ? knownEats(r.id) : designedEats(r.id).slice(0, 3).map(([fid]) => fid)).map(name).join('、');
        const lifePct = Math.round(r.life * 100);
        return h('div', { class: `lb-card ${on ? 'on' : ''}` },
          h('div', { class: 'lb-card-head' },
            h('b', {}, `${name(r.id)} ×${r.n}`),
            h('span', { class: `lb-tag ${on ? 'on' : ''}` }, on ? Z('✓ 挂钩中', '✓ Hooked') : wTag)
          ),
          h('div', { class: 'lb-vigor-row', style: { fontSize: '12px' } },
            h('span', {}, Z('活力', 'Vigor')),
            h('div', { class: 'sl-meter' },
              h('i', { class: lifePct < 40 ? 'apricot' : 'mint', style: { '--p': String(lifePct) } })
            ),
            h('span', { class: `lb-vigor-num ${lifePct < 40 ? 'low' : ''}` }, `${lifePct}%`)
          ),
          h('div', { style: { fontSize: '12px', color: 'var(--sl-ink-2)', lineHeight: '1.45' } },
            Z(`爱吃它的鱼：${targets}`, `Attracts: ${targets}`)
          ),
          h('div', { style: { display: 'flex', justifyContent: 'flex-end', marginTop: 'auto', paddingTop: '4px' } },
            h('button', {
              type: 'button',
              class: `btn sm ${on ? '' : 'jade'}`,
              onclick: (e) => {
                sfx.click && sfx.click();
                const cardEl = e.currentTarget.closest('.lb-card');
                springPop(cardEl, 0.94, 1.03);
                if (on) hookLiveBait(null);
                else hookLiveBait(r.id);
                if (onChanged) onChanged();
              }
            }, on ? Z('摘下休息', 'Unhook') : Z('挂到鱼钩上', 'Put on hook'))
          )
        );
      }))
    );
  }

  return box;
}

/* ---------- Standalone Fallback Panels ---------- */

export function openBaitShop(ui) {
  if (ui && typeof ui.armory === 'function') return ui.armory('shop', 'baits');
  openBaitPanel(ui, 'shop');
}
export function openBucket(ui) {
  if (ui && typeof ui.armory === 'function') return ui.armory('mine', 'baits');
  openBaitPanel(ui, 'bucket');
}

function closeOthers() {
  document.querySelectorAll('#ui .modal').forEach((m) => {
    const x = m.querySelector(':scope > .paper > .x');
    if (x) x.click();
  });
}

function openBaitPanel(ui, startTab) {
  closeOthers();
  ensureBucketStyles();
  const h = ui.h;
  let tab = startTab;
  ui.modal((p) => {
    const body = h('div', { class: 'bait-panel' });
    p.append(h('h2', {}, zh() ? '鲜活饵桶与海鲜小铺' : 'Live-Bait Bucket & Market'), body);
    const paint = () => {
      body.innerHTML = '';
      body.append(h('div', { class: 'seg bait-tabs', style: { marginBottom: '14px' } },
        h('button', { class: tab === 'bucket' ? 'on' : '', onclick: () => { tab = 'bucket'; paint(); } }, zh() ? `🪣 增氧饵桶 · ${baitBucket.total()} 尾` : `🪣 Bucket · ${baitBucket.total()}`),
        h('button', { class: tab === 'shop' ? 'on' : '', onclick: () => { tab = 'shop'; paint(); } }, zh() ? '🦐 买活饵' : '🦐 Buy live bait'),
        h('button', { class: tab === 'market' ? 'on' : '', onclick: () => { tab = 'market'; paint(); } }, zh() ? '🦀 海鲜摊' : '🦀 Market'),
        h('button', { class: tab === 'chart' ? 'on' : '', onclick: () => { tab = 'chart'; paint(); } }, zh() ? '📖 哪种饵引什么鱼' : '📖 Bait guide')));
      const box = h('div', { class: 'bait-body' });
      body.append(box);
      if (tab === 'bucket') {
        box.append(renderLiveBucketWidget(ui, {
          onChanged: paint,
          onOpenShop: () => { tab = 'shop'; paint(); }
        }));
      } else if (tab === 'shop') shopTab(ui, box, paint);
      else if (tab === 'market') marketTab(ui, box, paint);
      else chartTab(ui, box);
    };
    paint();
  }, { wide: true });
}

function shopTab(ui, box, paint) {
  const h = ui.h;
  box.append(h('p', { class: 'note' },
    zh() ? '大饵引大鱼：买下后直接放进随身增氧桶，空竿不损耗。'
         : 'Bigger bait brings bigger predators. Bags go straight into your aerated bucket.'));
  box.append(h('div', { class: 'grid' }, Object.entries(BAITFISH).map(([id, b]) => {
    const s = SPECIES[id];
    const water = b.water === 'sea' ? (zh() ? '海钓' : 'sea') : b.water === 'both' ? (zh() ? '淡海通用' : 'fresh · sea') : (zh() ? '淡水' : 'fresh');
    const eats = designedEats(id).slice(0, 3).map(([fid]) => name(fid)).join('、');
    return h('div', { class: 'cell' },
      h('div', { class: 't' }, name(id), ' ', h('span', { class: 'lb-tag' }, water)),
      h('div', { class: 's' }, `${b.pack} ${zh() ? '尾一袋' : 'per bag'}${s ? ` · ${s.len[0]}–${s.len[1]} cm` : ''}`, h('br'), zh() ? `常引来：${eats}` : `Brings: ${eats}`),
      h('div', { class: 'row' },
        h('span', { class: 'price' }, `${fmt(b.price)}`),
        h('button', { class: 'btn seal', onclick: () => {
          if (!isDev && profile.coins < b.price) { ui.toast(zh() ? '金币不够。' : 'Not enough coins.'); return; }
          if (!isDev) profile.coins -= b.price;
          baitBucket.add(id, b.pack);
          ui.refresh && ui.refresh();
          paint();
        } }, zh() ? '买一袋' : 'Buy')));
  })));
}

function marketTab(ui, box, paint) {
  const h = ui.h;
  box.append(h('p', { class: 'note' },
    zh() ? '码头现捞现卖：扇贝只有这里能买到，带去厨房能做美味食补菜；活虾还能直接挂钩钓鱼。'
         : 'Fresh off the pier: scallops are only sold here for cooking; live prawns can also go on the hook.'));
  box.append(h('div', { class: 'grid' }, MARKET.map((m) => {
    const sp = SPECIES[m.id];
    return h('div', { class: 'cell' },
      h('div', { class: 't' }, zh() ? sp.zh : sp.en),
      h('div', { class: 's' }, (zh() ? m.zh : m.en) + (m.asBait ? (zh() ? ' · 可挂钩当活饵' : ' · works as bait') : '')),
      h('div', { class: 'row' },
        h('span', { class: 'price' }, fmt(m.price)),
        h('button', { class: 'btn seal', onclick: () => {
          if (!isDev && profile.coins < m.price) { ui.toast(zh() ? '金币不够。' : 'Not enough coins.'); return; }
          if (!isDev) profile.coins -= m.price;
          if (m.asBait) baitBucket.add(m.id, m.n);
          for (let i = 0; i < Math.min(m.n, 3); i++) recordMarket(m.id);
          ui.toast(zh() ? '已装进鱼篓。' : 'Bought.');
          paint();
          ui.refresh && ui.refresh();
        } }, zh() ? '买一份' : 'Buy')));
  })));
}

function chartTab(ui, box) {
  const h = ui.h;
  box.append(h('p', { class: 'note' },
    zh() ? '亮色标签是你亲手用这种活饵钓上来过的鱼，问号是水边老钓友口耳相传的猎物。'
         : 'Lit tags are predators you have landed on that bait; question marks are still waiting to be caught.'));
  box.append(h('div', { class: 'lb-grid' }, Object.entries(BAITFISH).map(([id, b]) => {
    const known = knownEats(id);
    return h('div', { class: 'lb-card' },
      h('div', { class: 'lb-card-head' },
        h('b', {}, name(id)),
        h('span', { class: 'lb-tag' }, `${fmt(b.price)}`)
      ),
      h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '5px' } }, designedEats(id).map(([fid]) => {
        const got = known.includes(fid);
        return h('span', {
          class: `lb-tag ${got ? 'on' : ''}`,
          style: got ? {} : { opacity: '0.6' }
        }, got ? name(fid) : '？');
      })));
  })));
}

export function openRodShop(ui) {
  if (ui && typeof ui.armory === 'function') return ui.armory('shop', 'rods');
  closeOthers();
  const h = ui.h;
  ui.modal((p) => {
    const body = h('div', { class: 'rod-shop' });
    p.append(h('h2', {}, zh() ? '鱼竿小铺' : 'Rod Shop'), body);
    body.append(h('p', { class: 'note' },
      zh() ? '每支竿子有专属软硬调性；建议常备一支同钓法备用竿，以防遇巨物断竿。'
           : 'Each rod has its own action; keep a spare in your bag against monster break-offs.'));
    const paint = () => {
      body.querySelectorAll('.rod-sec').forEach((n) => n.remove());
      for (const [mode, list] of Object.entries(ROD_POWERS)) {
        body.append(h('div', { class: 'rod-sec' },
          h('div', { class: 'sec' }, MODES[mode] ? (zh() ? MODES[mode].zh : MODES[mode].en) : mode),
          h('div', { class: 'grid' }, list.map((rw) => {
            const owned = !!profile.rods[`${mode}:${rw.id}`];
            const inHand = (profile.gear[mode] && profile.gear[mode].power) === rw.id
              || ((!profile.gear[mode] || !profile.gear[mode].power) && rodPowerNear(mode, null).id === rw.id);
            return h('div', { class: `cell ${inHand ? 'on' : ''}` },
              h('div', { class: 't' }, zh() ? rw.zh : rw.en),
              h('div', { class: 's' }, zh() ? `能扛约 ${rodRatingFor(mode, rw.id).toFixed(1)} kg 的鱼` : `Holds ≈ ${rodRatingFor(mode, rw.id).toFixed(1)} kg`),
              h('div', { class: 'row' },
                h('span', { class: 'price' }, owned ? (zh() ? '已有' : 'Owned') : fmt(rw.price)),
                h('button', { class: `btn ${inHand ? '' : 'jade'}`, disabled: inHand, onclick: () => {
                  if (!owned) {
                    if (!buyRod(mode, rw.id)) { ui.toast(zh() ? '金币不够。' : 'Not enough coins.'); return; }
                  } else setGear(mode, { power: rw.id });
                  paint();
                } }, inHand ? (zh() ? '✓ 使用中' : '✓ In hand') : owned ? (zh() ? '换上' : 'Use') : (zh() ? '买下' : 'Buy'))));
          }))));
      }
    };
    paint();
  }, { wide: true });
}

/* ---------- Live World Wiring & Rod-Loss Animation ---------- */

let G = null, U = null;
let aeratorTick = 0;
const gone = [];
const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3();

export function installBait(game, ui) {
  G = game; U = ui;
  bus.on('landed', (c) => {
    if (!c || c.kind !== 'fish') return;
    const via = c.via || viaNow();
    if (via && BAITFISH[via]) learn(c.id, via);
    if (c.extra > 0 && baitBucket.asBait(c)) {
      baitBucket.add(c.id, c.extra);
      bus.emit('toast', zh() ? `串钩上还有 ${c.extra} 条${name(c.id)}，进了增氧饵桶。` : `${c.extra} more ${name(c.id)} on the sabiki; into the bucket.`);
    }
  });
  bus.on('rod-lost', ({ mode, why, spare }) => {
    const m = G.mode;
    const zhv = zh();
    if (m && m.rod) {
      if (why === 'drag') sendRodOff(m.rod);
      else snapRod(m.rod);
      m.rod.group.visible = false;
      m.rod.group.userData.keepHidden = true;
    }
    bus.emit('toast', spare
      ? (zhv ? `从包里拿出备用的 ${spare.zh} 竿。` : `Out of the bag comes the spare ${spare.en} rod.`)
      : (zhv ? `这个钓法手里没有竿了。` : `No rod left for this method.`));
    if (spare) G.rebuildRod = mode;
  });
  bus.on('rod-bought', ({ mode }) => { if (G.modeId === mode) G.rebuildRod = mode; });
  bus.on('bait-out', () => {
    if (G.modeId === 'tai') G.rebuildRod = 'tai';
    bus.emit('toast', zh() ? '饵鱼用完了，换回原来的饵。' : 'Out of bait fish; back to the usual bait.');
  });
}

function viaNow() {
  const m = G && G.mode;
  if (!m) return null;
  if (G.modeId === 'sea' && m.rig === 'live' && m.bait && m.bait.c) return m.bait.c.id;
  return null;
}

function sendRodOff(rod) {
  const g = rod.group.clone(true);
  G.scene.add(g);
  g.position.copy(rod.group.position);
  g.quaternion.copy(rod.group.quaternion);
  const dir = rod.axis.clone().setY(0);
  if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
  gone.push({ g, t: 0, dir: dir.normalize(), len: rod.length || 4, splashed: false, kind: 'drag', p0: g.position.clone(), q0: g.quaternion.clone() });
  if (sfx.rodDragged) sfx.rodDragged(); else sfx.splash(0.6);
}

function snapRod(rod) {
  const tip = rod.tipPos.clone();
  if (sfx.rodSnap) sfx.rodSnap(); else sfx.snap();
  if (G.fx) G.fx.splash(tip.x, tip.z, 0.35);
}

export function updateBait(dt) {
  if (!G) return;
  // When the portable aerator pump is turned on, gently keep live bait oxygenated
  if (profile.settings && profile.settings.aeratorOn !== false) {
    aeratorTick += dt;
    if (aeratorTick >= 90) {
      aeratorTick = 0;
      if (profile.baitBucket && Object.keys(profile.baitBucket).length > 0) {
        bucketStir();
      }
    }
  }
  for (let i = gone.length - 1; i >= 0; i--) {
    const r = gone[i];
    r.t += dt;
    const T = 2.6;
    const d = Math.min(1, r.t / T);
    r.g.position.copy(r.p0).addScaledVector(r.dir, r.len * 0.55 * Math.sqrt(d));
    r.g.position.y = r.p0.y - 0.55 * Math.pow(d, 3);
    SIDE.crossVectors(r.dir, UP).normalize();
    r.g.quaternion.copy(r.q0);
    r.g.rotateOnWorldAxis(SIDE, -1.05 * Math.pow(d, 2));
    if (!r.splashed && d > 0.18 && G.fx) {
      r.splashed = true;
      const p = r.g.position;
      G.fx.splash(p.x + r.dir.x * r.len * 0.5, p.z + r.dir.z * r.len * 0.5, 0.9);
    }
    if (r.t > T) { G.scene.remove(r.g); gone.splice(i, 1); }
  }
  if (G.rebuildRod && G.mode && G.state === 'play' && ['ready'].includes(G.mode.state) && !gone.length) {
    const mode = G.rebuildRod; G.rebuildRod = null;
    if (G.modeId === mode) G.setMode(mode);
  }
}

export { selfHook, selfHookChance };
