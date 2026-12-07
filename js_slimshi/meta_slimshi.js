/* The reasons to come back: three daily tasks with a weekly reward track, and tournaments —
   a timed match on one swim against named AI anglers with a live leaderboard, announcer
   lines when someone lands a good one, and a podium at the end. */

import { bus, seeded, clamp, rand, pick } from './core_slimshi.js';
import { profile, save, spotOpen, addXp, checkAchievements } from './profile_slimshi.js';
import { SPECIES, SPOTS, MODES } from './content_slimshi.js';
import { sfx } from './audio_slimshi.js';
import { installBait, updateBait } from './bait_slimshi.js';
import { tourneyBannerUrl } from './customtex_slimshi.js';

const zh = () => profile.settings.lang === 'zh';
const name = (o) => (zh() ? o.zh : o.en);

/* ---------- daily tasks ---------- */

const TEMPLATES = {
  catchN:   { goal: (r) => 4 + Math.floor(r() * 4), zh: (g) => `钓上 ${g} 条鱼`, en: (g) => `Land ${g} fish`, coins: 1500 },
  species:  { goal: () => 1, zh: (g, p) => `在${p.spotZh}钓到一条${p.fishZh}`, en: (g, p) => `Catch a ${p.fishEn} at ${p.spotEn}`, coins: 3000 },
  quality:  { goal: () => 1, zh: () => '钓到一条 Fida 指数 80 以上的鱼', en: () => 'Land a fish with a Fida index of 80+', coins: 2500 },
  heavy:    { goal: () => 1, zh: (g, p) => `钓到一条 ${p.kg} kg 以上的鱼`, en: (g, p) => `Land a fish over ${p.kg} kg`, coins: 2500 },
  mode:     { goal: () => 3, zh: (g, p) => `用${p.modeZh}钓上 ${g} 条`, en: (g, p) => `Land ${g} with ${p.modeEn}`, coins: 2000 },
  reviews:  { goal: () => 10, zh: (g) => `质检 ${g} 条数据`, en: (g) => `Review ${g} data items`, coins: 1200 },
  chum:     { goal: () => 2, zh: (g) => `打 ${g} 次窝`, en: (g) => `Chum the swim ${g} times`, coins: 800 },
  photo:    { goal: () => 1, zh: () => '拍一张照片（P 键）', en: () => 'Take a photo (P)', coins: 800 },
  loops:    { goal: () => 5, zh: (g) => `飞蝇钓甩出 ${g} 个漂亮的线圈`, en: (g) => `Throw ${g} beautiful fly loops`, coins: 1500 },
  tipup:    { goal: () => 1, zh: () => '冰钓：从旗子那边拉上一条鱼', en: () => 'Ice: land a fish from the tip-up', coins: 2500 }
};
const TRACK = [
  { stars: 2, zh: '金币 3000', en: '3,000 coins', give: () => { profile.coins += 3000; } },
  { stars: 4, zh: '窝料 8 袋', en: '8 bags of chum', give: () => { profile.chum += 8; } },
  { stars: 6, zh: '雷管 1 根', en: '1 stick of dynamite', give: () => { profile.dynamite += 1; } },
  { stars: 9, zh: '金币 12000', en: '12,000 coins', give: () => { profile.coins += 12000; } },
  { stars: 12, zh: '飘带飞蝇 + 波爬', en: 'Streamer fly + popper', give: () => { profile.flies = { ...profile.flies, streamer: true }; profile.lures = { ...profile.lures, popper: true }; } }
];

function dayKey(d = new Date()) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
function weekKey(d = new Date()) { const t = new Date(d); t.setDate(t.getDate() - ((t.getDay() + 6) % 7)); return dayKey(t); }

function rollTasks() {
  const day = dayKey();
  const r = seeded(Number(day.replace(/-/g, '')) + (profile.identity || '').length * 7);
  const open = SPOTS.filter((s) => spotOpen(s) && s.id !== 'neighbor');
  const kinds = Object.keys(TEMPLATES).filter((k) => {
    if (k === 'loops') return open.some((s) => s.modes.includes('fly'));
    if (k === 'tipup') return open.some((s) => s.modes.includes('ice'));
    return true;
  });
  const chosen = [];
  while (chosen.length < 3) { const k = kinds[Math.floor(r() * kinds.length)]; if (!chosen.includes(k)) chosen.push(k); }
  return chosen.map((kind) => {
    const t = TEMPLATES[kind];
    const params = {};
    if (kind === 'species') {
      const s = open[Math.floor(r() * open.length)];
      const fish = Object.entries(SPECIES).filter(([, f]) => (f.where[s.id] || 0) >= 4);
      const [id, f] = fish.length ? fish[Math.floor(r() * fish.length)] : ['crucian', SPECIES.crucian];
      Object.assign(params, { spot: s.id, spotZh: s.zh, spotEn: s.en, fish: id, fishZh: f.zh, fishEn: f.en });
    }
    if (kind === 'heavy') params.kg = pick([1, 1.5, 2, 3]);
    if (kind === 'mode') { const m = pick(open.flatMap((s) => s.modes).filter((x) => x !== 'raid')); Object.assign(params, { mode: m, modeZh: MODES[m].zh, modeEn: MODES[m].en }); }
    return { kind, params, goal: t.goal(r), progress: 0, done: false, claimed: false };
  });
}

export function createMeta(game, ui) {
  const M = {};
  // live bait, the bait bucket and rods you can lose: their listeners and the lost-rod animation
  installBait(game, ui);
  function state() {
    if (!profile.tasks || profile.tasks.day !== dayKey() || profile.tasks.list.some((t) => !TEMPLATES[t.kind])) {
      const keep = profile.tasks && profile.tasks.week === weekKey() ? { stars: profile.tasks.stars, track: profile.tasks.track } : { stars: 0, track: [] };
      profile.tasks = { day: dayKey(), week: weekKey(), list: rollTasks(), ...keep };
      save();
    }
    return profile.tasks;
  }
  M.claimable = () => { const s = state(); return s.list.filter((t) => t.done && !t.claimed).length + TRACK.filter((tr, i) => s.stars >= tr.stars && !s.track[i]).length; };
  function bump(kind, test = () => true, by = 1) {
    const s = state();
    for (const t of s.list) {
      if (t.kind !== kind || t.done || !test(t)) continue;
      t.progress = Math.min(t.goal, t.progress + by);
      if (t.progress >= t.goal) {
        t.done = true;
        sfx.chime && sfx.chime();
        bus.emit('toast', (zh() ? '任务完成 · ' : 'Task done · ') + M.taskText(t));
      }
    }
    save();
    bus.emit('tasks-changed');
  }
  M.taskText = (t) => (zh() ? TEMPLATES[t.kind].zh(t.goal, t.params) : TEMPLATES[t.kind].en(t.goal, t.params));

  bus.on('landed', (c) => {
    if (!c || c.kind !== 'fish') return;
    const spot = game.spotDef && game.spotDef.id, mode = game.modeId;
    const st = profile.stats;
    st[`m_${mode}`] = (st[`m_${mode}`] || 0) + 1;
    st[`at_${spot}`] = (st[`at_${spot}`] || 0) + 1;
    if (game.weatherName === 'storm') st.storm = (st.storm || 0) + 1;
    checkAchievements();
    bump('catchN');
    bump('species', (t) => t.params.spot === spot && t.params.fish === c.id);
    bump('quality', () => (c.q || 0) >= 80);
    bump('heavy', (t) => c.weightKg >= t.params.kg);
    bump('mode', (t) => t.params.mode === mode);
    if (M.tour) M.tour.onCatch(c);
  });
  bus.on('review-done', () => bump('reviews'));
  bus.on('chum', () => bump('chum'));
  bus.on('photo', () => { profile.stats.photos = (profile.stats.photos || 0) + 1; checkAchievements(); bump('photo'); });
  bus.on('cast-grade', (g) => { if (g === 'great') bump('loops'); });
  bus.on('tipup-catch', () => { profile.stats.tipups = (profile.stats.tipups || 0) + 1; checkAchievements(); bump('tipup'); });

  /* the task sheet */
  M.open = () => {
    const h = ui.h;
    ui.modal((p, close) => {
      const paint = () => {
        const s = state();
        p.querySelectorAll('.tk-body').forEach((n) => n.remove());
        const body = h('div', { class: 'tk-body' });
        body.append(h('h2', { class: 'brush' }, zh() ? '今日任务' : 'Today'), h('p', { class: 'note' }, zh() ? '每天刷新三条。完成一条得一颗星，星星攒到下面的奖励轨道上，每周一清零。' : 'Three new tasks a day. Each one earns a star; stars fill the reward track below, which resets on Mondays.'));
        for (const t of s.list) {
          const pct = Math.round((t.progress / t.goal) * 100);
          const claim = h('button', { class: `btn ${t.done && !t.claimed ? 'seal' : ''}`, disabled: !t.done || t.claimed ? true : null, onclick: () => {
            t.claimed = true; s.stars += 1; profile.coins += TEMPLATES[t.kind].coins; addXp(40); save(); sfx.coin(); paint(); bus.emit('tasks-changed');
          } }, t.claimed ? (zh() ? '已领' : 'Claimed') : (zh() ? '领取' : 'Claim'));
          body.append(h('div', { class: `tk-card ${t.done ? 'done' : ''}` },
            h('div', { class: 'tk-txt' }, h('b', {}, M.taskText(t)), h('span', {}, `+${TEMPLATES[t.kind].coins.toLocaleString()} ${zh() ? '金币' : 'coins'} · ★1`)),
            h('div', { class: 'tk-bar' }, h('i', { style: { width: `${pct}%` } }), h('em', {}, `${t.progress} / ${t.goal}`)),
            claim,
            t.claimed ? h('div', { class: 'seal-stamp tk-stamp' }, zh() ? '完成' : 'Done') : null));
        }
        // the weekly track
        const max = TRACK[TRACK.length - 1].stars;
        const track = h('div', { class: 'tk-track' }, h('div', { class: 'tk-line' }, h('i', { style: { width: `${clamp(s.stars / max, 0, 1) * 100}%` } })));
        TRACK.forEach((tr, i) => {
          const ready = s.stars >= tr.stars && !s.track[i];
          const node = h('button', { class: `tk-node ${s.track[i] ? 'got' : ready ? 'ready' : ''}`, style: { left: `${(tr.stars / max) * 100}%` }, onclick: () => {
            if (!ready) return; s.track[i] = true; tr.give(); save(); sfx.coin(); sfx.chime && sfx.chime(); paint(); bus.emit('tasks-changed');
          } }, h('b', {}, `★${tr.stars}`), h('span', {}, name(tr)));
          track.append(node);
        });
        body.append(h('div', { class: 'tk-week' }, h('span', {}, zh() ? `本周星星 ★${s.stars}` : `Stars this week ★${s.stars}`)), track);
        p.append(body);
      };
      paint();
    }, { wide: true });
  };

  /* ---------- tournaments ---------- */

  // generic angler nicknames (no real people); 'Opus' is the house standard and fishes a bit better
  const RIVALS = zh() ? ['老张', '钓鱼佬阿强', '夜钓王', '野钓小陈', '路亚少年', '水库钓神', '黑坑老李', '空军司令', 'Opus'] : ['Old Zhang', 'Big Qiang', 'Night King', 'Chen the Wild', 'Lure Kid', 'Reservoir Ghost', 'Pay-pond Li', 'Blank Captain', 'Opus'];
  const EVENTS = [
    { id: 'res', zh: '水库周末杯', en: 'Reservoir Weekend Cup', spot: 'reservoir', modes: ['tai', 'lure'], minutes: 6, rule: 'total', fee: 1000, prize: [20000, 8000, 3000], skill: 1.0 },
    { id: 'fly', zh: '山溪飞蝇赛', en: 'Stream Fly Open', spot: 'stream', modes: ['fly'], minutes: 5, rule: 'biggest', fee: 2000, prize: [30000, 12000, 5000], skill: 1.1 },
    { id: 'ice', zh: '冰湖条数赛', en: 'Frozen Lake Numbers', spot: 'ice', modes: ['ice'], minutes: 6, rule: 'count', fee: 1500, prize: [25000, 10000, 4000], skill: 1.0 },
    { id: 'coast', zh: '礁石海鲈赛', en: 'Rock Bass Derby', spot: 'coast', modes: ['lure'], minutes: 6, rule: 'total', fee: 2500, prize: [40000, 15000, 6000], skill: 1.2 },
    { id: 'harbor', zh: '远海黑潮巨物杯', en: 'Offshore Pelagic Slam', spot: 'harbor', modes: ['sea'], minutes: 7, rule: 'biggest', fee: 4000, prize: [80000, 30000, 12000], skill: 1.3, flagship: true }
  ];
  const RULE = { total: { zh: '总重量', en: 'total weight' }, biggest: { zh: '最大单尾', en: 'biggest fish' }, count: { zh: '条数', en: 'number of fish' } };
  const score = (e, list) => (e.rule === 'count' ? list.length : e.rule === 'biggest' ? Math.max(0, ...list) : list.reduce((a, b) => a + b, 0));
  const fmt = (e, v) => (e.rule === 'count' ? `${v}` : `${v.toFixed(2)} kg`);

  function podiumTrophySvg(tier) {
    const pal = tier === 1
      ? { g0: '#fff2b2', g1: '#e6b44c', g2: '#9a6818', rim: '#ffe28a', gem: '#d94436' }
      : tier === 2
        ? { g0: '#f5f8fc', g1: '#b9c4d0', g2: '#6d7885', rim: '#e4ecf5', gem: '#3a7ca5' }
        : { g0: '#f6d6bc', g1: '#c98352', g2: '#7a4422', rim: '#eab289', gem: '#2d6b5c' };
    const gid = `tr-cup-${tier}`;
    return `<svg viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${pal.g0}"/>
          <stop offset="52%" stop-color="${pal.g1}"/>
          <stop offset="100%" stop-color="${pal.g2}"/>
        </linearGradient>
      </defs>
      <circle cx="24" cy="22" r="18" fill="rgba(255,255,255,0.22)" stroke="${pal.rim}" stroke-width="1.2" stroke-dasharray="2.5 2"/>
      <path d="M14 13h20v6c0 6.2-4.2 10.8-10 11.6V35h6.5a1.5 1.5 0 0 1 1.5 1.5V39H16v-2.5A1.5 1.5 0 0 1 17.5 35H24v-4.4C18.2 29.8 14 25.2 14 19v-6z" fill="url(#${gid})" stroke="${pal.g2}" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M14 15h-3.5c-1.4 0-2.5 1.2-2.5 2.7 0 3.3 2.4 6 6 6.5M34 15h3.5c1.4 0 2.5 1.2 2.5 2.7 0 3.3-2.4 6-6 6.5" fill="none" stroke="url(#${gid})" stroke-width="2.2" stroke-linecap="round"/>
      <rect x="14" y="38.5" width="20" height="3.5" rx="1.2" fill="${pal.g2}"/>
      <circle cx="24" cy="20" r="3.2" fill="${pal.gem}" stroke="${pal.g0}" stroke-width="0.9"/>
    </svg>`;
  }

  const hud = ui.h('div', { id: 'tourney', class: 'hidden' });
  document.getElementById('hud') ? document.getElementById('hud').append(hud) : document.body.append(hud);

  M.tourList = () => {
    const h = ui.h;
    ui.modal((p, close) => {
      p.append(h('h2', { class: 'brush' }, zh() ? '钓赛' : 'Tournaments'), h('p', { class: 'note' }, zh() ? '限时比赛，和别的钓手同场竞技。只算比赛时间里钓上来的鱼，杂物不算。' : 'A timed match against other anglers on the same swim. Only fish landed during the match count; junk does not.'));
      const list = h('div', { class: 'tr-list' });
      for (const e of EVENTS) {
        const sp = SPOTS.find((s) => s.id === e.spot);
        const open = spotOpen(sp);
        const bannerSrc = e.id === 'harbor' ? (tourneyBannerUrl('coast') || tourneyBannerUrl(e.id)) : tourneyBannerUrl(e.id);
        const bannerEl = bannerSrc ? h('div', { class: `tr-banner ev-${e.id}` },
          h('img', {
            src: bannerSrc,
            alt: '',
            loading: 'lazy',
            onerror: (ev) => {
              const wrap = ev.currentTarget && ev.currentTarget.parentElement;
              if (wrap) wrap.classList.add('hidden');
            }
          }),
          h('div', { class: 'tr-banner-shade' }),
          h('div', { class: 'tr-banner-tags' },
            e.flagship ? h('span', { class: 'tr-pill grand' }, zh() ? '★ 黑潮大满贯' : '★ Pelagic Slam') : null,
            h('span', { class: 'tr-pill' }, `${name(RULE[e.rule])} · ${e.minutes} ${zh() ? '分钟' : 'min'}`))
        ) : null;

        list.append(h('div', { class: `tr-card ${e.flagship ? 'flagship' : ''} ${open ? '' : 'locked'}`.trim() },
          bannerEl,
          h('div', { class: 'tr-card-body' },
            h('div', { class: 'tr-card-top' },
              h('b', {}, name(e)),
              h('span', { class: 'tr-spot' }, `${name(sp)} · ${e.modes.map((m) => name(MODES[m])).join(' / ')}`)),
            h('span', { class: 'tr-meta' }, `${zh() ? '赛制：比' : 'Scored by '} ${name(RULE[e.rule])} · ${zh() ? '报名费' : 'Entry'} ${e.fee.toLocaleString()}`),
            h('span', { class: 'tr-prize' }, zh() ? `🏆 冠军 ${e.prize[0].toLocaleString()} · 亚军 ${e.prize[1].toLocaleString()} · 季军 ${e.prize[2].toLocaleString()}` : `🏆 1st ${e.prize[0].toLocaleString()} · 2nd ${e.prize[1].toLocaleString()} · 3rd ${e.prize[2].toLocaleString()}`),
            h('button', { class: 'btn seal', disabled: !open || profile.coins < e.fee ? true : null, onclick: () => { close(); M.startTour(e); } }, open ? (zh() ? '报名参赛' : 'Enter Match') : (zh() ? '钓点未解锁' : 'Swim locked')))));
      }
      p.append(list);
    }, { wide: true });
  };

  M.startTour = (e) => {
    profile.coins -= e.fee; save();
    const rivals = [...RIVALS].sort(() => Math.random() - 0.5).slice(0, 5).map((n) => ({ name: n, catches: [], skill: e.skill * (0.7 + Math.random() * 0.6) * (n === 'Opus' ? 1.35 : 1), next: rand(10, 40) }));
    hud._refs = null;
    M.tour = {
      e, left: e.minutes * 60, mine: [], rivals, done: false,
      prevPlace: 5, flashUntil: 0, overtakeUntil: 0, sprint60: false, sprint15: false,
      onCatch(c) {
        if (this.done) return;
        this.mine.push(c.weightKg);
        this.flashUntil = performance.now() + 900;
        sfx.chime && sfx.chime();
        renderHud(true);
      }
    };
    ui.go(e.spot, e.modes[0]);
    bus.emit('toast', zh() ? `比赛开始！${e.zh} · ${e.minutes} 分钟` : `The match is on · ${e.en} · ${e.minutes} min`);
    renderHud();
  };

  function species(e) {
    const finned = Object.entries(SPECIES).filter(([, f]) => (f.where[e.spot] || 0) > 0 && !f.seafood);
    return finned.length ? finned : Object.entries(SPECIES).filter(([, f]) => (f.where[e.spot] || 0) > 0);
  }
  function rivalCatch(e, r) {
    const pool = species(e);
    const [id, f] = pool[Math.floor(Math.random() * pool.length)];
    const t = clamp(Math.random() * 0.6 + Math.random() * 0.4 * r.skill, 0, 1);
    const L = f.len[0] + (f.len[1] - f.len[0]) * t;
    const kg = Math.round(((f.a * Math.pow(L, f.b)) / 1000) * 100) / 100;
    r.catches.push(kg);
    return { id, f, kg };
  }

  function standings(T) {
    const rows = [
      { name: zh() ? '你' : 'You', me: true, v: score(T.e, T.mine), count: T.mine.length },
      ...T.rivals.map((r) => ({ name: r.name, v: score(T.e, r.catches), count: r.catches.length }))
    ];
    rows.sort((a, b) => (b.v - a.v) || (b.count - a.count) || (a.me ? 1 : -1));
    return rows;
  }

  function ensureHudRefs() {
    if (hud._refs) return hud._refs;
    const h = ui.h;
    hud.innerHTML = '';
    const titleEl = h('b', {});
    const sprintTagEl = h('span', { class: 'tn-sprint-tag hidden' });
    const clockEl = h('span', { class: 'tn-clock' });
    const headEl = h('div', { class: 'tn-head' }, h('div', { class: 'tn-title-wrap' }, titleEl, sprintTagEl), clockEl);
    const gapEl = h('div', { class: 'tn-gap' });
    const rowEls = Array.from({ length: 6 }, () => {
      const rk = h('i', {});
      const nm = h('span', {});
      const sc = h('em', {});
      const el = h('div', { class: 'tn-row' }, rk, nm, sc);
      return { el, rk, nm, sc };
    });
    const listEl = h('div', { class: 'tn-rows' }, ...rowEls.map((r) => r.el));
    hud.append(headEl, gapEl, listEl);
    hud._refs = { titleEl, sprintTagEl, clockEl, gapEl, rowEls };
    return hud._refs;
  }

  function formatGapText(T, rows, myIdx) {
    const me = rows[myIdx];
    const isCount = T.e.rule === 'count';
    if (myIdx === 0) {
      const sec = rows[1] ? rows[1].v : 0;
      const lead = me.v - sec;
      if (me.v <= 0 && lead <= 0) {
        return { cls: 'even', txt: zh() ? '并列榜首 · 静待首尾开张' : 'Tied · First fish takes lead' };
      }
      if (lead > 0) {
        const dStr = isCount ? `${lead}` : `${lead.toFixed(2)} kg`;
        return { cls: 'ahead', txt: zh() ? `👑 领先 +${dStr}${isCount ? ' 条' : ''}` : `👑 Lead +${dStr}` };
      }
      return { cls: 'ahead', txt: zh() ? '👑 并列第 1 · 紧咬同分' : '👑 Tied for 1st' };
    }
    const diff = Math.max(0, rows[0].v - me.v);
    if (diff <= 0) {
      return { cls: 'even', txt: zh() ? `第 ${myIdx + 1} 名 · 与榜首同分` : `#${myIdx + 1} · Tied with 1st` };
    }
    const dStr = isCount ? `${diff}` : `${diff.toFixed(2)} kg`;
    return { cls: 'chase', txt: zh() ? `距榜首差 ${dStr}${isCount ? ' 条' : ''}` : `Behind 1st by ${dStr}` };
  }

  function renderHud(fromCatch = false) {
    const T = M.tour;
    if (!T) { hud.classList.add('hidden'); hud.classList.remove('sprint', 'overtake-box'); return; }
    hud.classList.remove('hidden');
    const refs = ensureHudRefs();
    const now = performance.now();
    const secLeft = Math.max(0, T.left);
    const m = Math.floor(secLeft / 60), s = Math.floor(secLeft % 60);

    const rows = standings(T);
    const myIdx = rows.findIndex((r) => r.me);
    let justOvertook = false;
    if (T.mine.length > 0 && myIdx < T.prevPlace) {
      justOvertook = true;
      T.overtakeUntil = now + 1850;
      if (myIdx === 0) {
        bus.emit('toast', zh() ? `🔥 反超登顶！你已跃居【${T.e.zh}】实时榜第 1 名！` : `🔥 Overtake! You took 1st place in ${T.e.en}!`);
      } else if (myIdx < 3) {
        bus.emit('toast', zh() ? `⚡ 名次反超！跃升至实时榜第 ${myIdx + 1} 名！` : `⚡ Rank up! Climbed to #${myIdx + 1}!`);
      }
    }
    T.prevPlace = myIdx;

    const inSprint = secLeft <= 60 && secLeft > 0;
    const inHot = secLeft < 15 && secLeft > 0;
    hud.classList.toggle('sprint', inSprint);
    hud.classList.toggle('overtake-box', now < T.overtakeUntil);

    refs.titleEl.textContent = name(T.e);
    refs.sprintTagEl.classList.toggle('hidden', !inSprint);
    if (inSprint) refs.sprintTagEl.textContent = zh() ? '冲刺' : 'SPRINT';
    refs.clockEl.className = `tn-clock ${inHot ? 'hot' : inSprint ? 'sprint' : ''}`.trim();
    refs.clockEl.textContent = `${m}:${String(s).padStart(2, '0')}`;

    const gapInfo = formatGapText(T, rows, myIdx);
    refs.gapEl.className = `tn-gap ${gapInfo.cls}`;
    refs.gapEl.textContent = gapInfo.txt;

    const showFlash = now < T.flashUntil;
    const showOvertake = now < T.overtakeUntil;
    for (let i = 0; i < 6; i++) {
      const slot = refs.rowEls[i];
      const r = rows[i];
      if (!r) { slot.el.classList.add('hidden'); continue; }
      slot.el.classList.remove('hidden');
      const cls = `tn-row ${r.me ? 'me' : ''} ${r.me && showFlash ? 'flash' : ''} ${r.me && showOvertake ? 'overtake' : ''}`.trim();
      if (justOvertook && r.me) {
        slot.el.className = 'tn-row me';
        void slot.el.offsetWidth;
      } else if (fromCatch && r.me) {
        slot.el.className = 'tn-row me';
        void slot.el.offsetWidth;
      }
      slot.el.className = cls;
      slot.rk.textContent = `${i + 1}`;
      slot.nm.textContent = r.name;
      slot.sc.textContent = fmt(T.e, r.v);
    }
  }

  let hudT = 0;
  M.update = (dt) => {
    updateBait(dt);
    const T = M.tour;
    if (!T || T.done) return;
    if (game.state === 'idle' || game.paused) return;
    T.left -= dt;
    if (T.left <= 60 && T.left > 0 && !T.sprint60) {
      T.sprint60 = true;
      sfx.chime && sfx.chime();
      bus.emit('toast', zh() ? `⏱ 决赛冲刺播报：【${T.e.zh}】进入最后 60 秒黄金冲刺！` : `⏱ Final Sprint: 60 seconds remaining in ${T.e.en}!`);
      renderHud();
    }
    if (T.left <= 15 && T.left > 0 && !T.sprint15) {
      T.sprint15 = true;
      bus.emit('toast', zh() ? '🔔 最后 15 秒倒计时！稳住泄力抓紧起鱼！' : '🔔 Final 15 seconds! Bring your fish to the net!');
      renderHud();
    }
    // rivals fish too: a catch every so often, better anglers more often
    const bigToastKg = T.e.spot === 'harbor' ? 6.5 : 1.2;
    for (const r of T.rivals) {
      r.next -= dt * r.skill;
      if (r.next <= 0) {
        r.next = rand(25, 70);
        const got = rivalCatch(T.e, r);
        if (got.kg > bigToastKg || Math.random() < 0.25) bus.emit('toast', zh() ? `${r.name} 钓上一条 ${got.f.zh}，${got.kg} kg` : `${r.name} lands a ${got.f.en}, ${got.kg} kg`);
      }
    }
    hudT -= dt;
    if (hudT <= 0) { hudT = 0.5; renderHud(); }
    if (T.left <= 0) M.finish();
  };

  M.finish = () => {
    const T = M.tour;
    T.done = true;
    const rows = standings(T);
    const place = rows.findIndex((r) => r.me);
    const prize = place < 3 && T.mine.length ? T.e.prize[place] : 0;
    profile.coins += prize;
    profile.stats.tourneys = (profile.stats.tourneys || 0) + 1;
    if (place === 0 && T.mine.length) profile.stats.tourWins = (profile.stats.tourWins || 0) + 1;
    checkAchievements();
    save();
    sfx.chime && sfx.chime();
    const h = ui.h;
    const medalTitle = (idx) => (zh() ? ['冠军金杯', '亚军银杯', '季军铜杯'][idx] : ['Gold Cup', 'Silver Cup', 'Bronze Cup'][idx]);
    ui.modal((p, close) => {
      p.append(h('h2', { class: 'brush' }, zh() ? '比赛结束' : 'Final whistle'), h('p', { class: 'note' }, `${name(T.e)} · ${zh() ? '比' : 'scored by'} ${name(RULE[T.e.rule])}`));
      const podium = h('div', { class: 'tn-podium' });
      [1, 0, 2].forEach((i) => {
        const r = rows[i];
        if (!r) return;
        const stepPrize = r.count > 0 ? T.e.prize[i] : 0;
        podium.append(h('div', { class: `pd pd${i + 1} ${r.me ? 'me' : ''}` },
          h('div', { class: `pd-trophy tier-${i + 1}`, html: podiumTrophySvg(i + 1) }),
          h('span', { class: 'pd-medal' }, medalTitle(i)),
          h('b', {}, r.name),
          h('em', {}, fmt(T.e, r.v)),
          stepPrize ? h('small', { class: 'pd-prize' }, `+${stepPrize.toLocaleString()}`) : null,
          h('i', {}, i + 1)));
      });
      p.append(podium);
      const table = h('div', { class: 'tn-final' });
      rows.forEach((r, i) => table.append(h('div', { class: `tn-row ${r.me ? 'me' : ''}` },
        h('i', {}, i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1),
        h('span', {}, r.name),
        h('em', {}, fmt(T.e, r.v)))));
      p.append(table);
      p.append(h('p', { class: 'tn-result' }, prize ? (zh() ? `第 ${place + 1} 名，斩获奖金 ${prize.toLocaleString()} 金币！` : `Place ${place + 1}. Prize: ${prize.toLocaleString()} coins.`) : (zh() ? `第 ${place + 1} 名。下次再战！` : `Place ${place + 1}. Next time.`)));
      if (place === 0 && T.mine.length) p.append(h('div', { class: 'seal-stamp tn-stamp' }, zh() ? '冠军' : 'Champion'));
      p.append(h('button', { class: 'btn seal', onclick: close }, zh() ? '好' : 'OK'));
    }, { onClose: () => { M.tour = null; renderHud(); } });
  };
  M.quitTour = () => { M.tour = null; renderHud(); };
  return M;
}
