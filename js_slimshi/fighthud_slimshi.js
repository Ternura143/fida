/* The fight on screen. Two pieces, kept apart so neither sits over the line or the fish:
   - the instrument card (bottom-left): a tension dial against the line's rating with the drag
     marked on it, line out against what the spool holds, reel speed and drag, and a small
     steering strip that shows which way the fish is going and which way the rod is pressing;
   - the fish bar (top centre): the fish's strength, its name once it has been seen, and the
     three beats of a fight said plainly: it runs, it is tiring, land it now.
   Danger is felt at the edge of the screen (a faint red rim that grows toward the break),
   never as a box in the middle. */

import { clamp } from './core_slimshi.js';
import { SPECIES, SPECIALS } from './content_slimshi.js';
import { profile } from './profile_slimshi.js';

const NS = 'http://www.w3.org/2000/svg';
// the dial: a 200° arc so the needle never lies flat; 0 = slack, 1 = the line's rating
const A0 = Math.PI * 1.06, A1 = -Math.PI * 0.06, CX = 110, CY = 104, R = 84;
const ang = (v) => A0 + (A1 - A0) * clamp(v, 0, 1);
const pt = (v, r) => [CX + Math.cos(ang(v)) * r, CY - Math.sin(ang(v)) * r];
const arc = (v0, v1, r) => {
  const [x0, y0] = pt(v0, r), [x1, y1] = pt(v1, r);
  const large = Math.abs(ang(v1) - ang(v0)) > Math.PI ? 1 : 0;
  return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
};

export function createFightHud(h, game) {
  const zh = () => profile.settings.lang !== 'en';
  const L = (o) => (zh() ? o.zh : o.en);

  if (typeof document !== 'undefined' && !document.getElementById('fida-fighthud-ext')) {
    const st = document.createElement('style');
    st.id = 'fida-fighthud-ext';
    st.textContent = `
      #fight .pump-badge {
        flex-basis: 100%; display: flex; align-items: center; justify-content: center; gap: 6px;
        padding: 4px 10px; margin-top: 2px; border-radius: 999px;
        font-family: var(--serif); font-size: 12.5px; font-weight: 600; letter-spacing: .02em;
        border: 1px solid rgba(245,242,234,.22); background: rgba(245,242,234,.08); color: #f5f2ea;
        transition: background .16s ease, border-color .16s ease, color .16s ease, transform .14s ease;
      }
      #fight .pump-badge:empty { display: none; }
      #fight .pump-badge.up { background: rgba(240,190,90,.18); border-color: rgba(240,190,90,.55); color: #ffe2a4; }
      #fight .pump-badge.lifting { background: rgba(240,190,90,.28); border-color: rgba(255,214,120,.8); color: #fff1cc; }
      #fight .pump-badge.drop { background: rgba(128,214,168,.20); border-color: rgba(128,214,168,.72); color: #ccf8de; animation: pumpCue .65s ease-in-out infinite alternate; }
      #fight .pump-badge.wind { background: rgba(96,210,152,.30); border-color: rgba(144,240,186,.92); color: #eafff2; box-shadow: 0 0 12px rgba(110,225,165,.28); }
      #fight .pump-badge.grind { background: rgba(228,84,62,.28); border-color: rgba(255,126,96,.88); color: #ffd4c8; animation: dialShake .16s linear infinite; }
      #fight .row.abrasion.hidden { display: none; }
      #fight .row.abrasion b { color: #ffcf8a; font-size: 14px; }
      #fight .row.abrasion.scraping b { color: #ff8a70; }
      #fight .row.abrasion .spool i { background: linear-gradient(90deg, #f0be5a, #e4543e); transition: width .1s linear; }
      #fight .row.abrasion.scraping .spool { box-shadow: 0 0 0 1px rgba(255,110,80,.75); }
      #fishbar .cover-alert {
        display: none; margin: 7px auto 0; padding: 5px 12px 6px; max-width: 96%; border-radius: 10px;
        background: linear-gradient(90deg, rgba(185,56,28,.86), rgba(218,116,28,.86));
        border: 1px solid rgba(255,212,140,.9); color: #fff8ec;
        font-family: var(--serif); font-size: 13.5px; font-weight: 600;
        box-shadow: 0 4px 16px rgba(220,68,36,.42);
        animation: coverFlash .48s ease-in-out infinite alternate;
      }
      #fishbar .cover-alert.on { display: block; }
      #fishbar .cover-alert .turn-bar {
        height: 4px; margin-top: 4px; border-radius: 2px; background: rgba(10,16,16,.45); overflow: hidden;
      }
      #fishbar .cover-alert .turn-bar i {
        display: block; height: 100%; width: 0; background: linear-gradient(90deg, #ffe08a, #98f0b8);
        transition: width .08s linear;
      }
      #fishbar.land.harpoon .tag {
        padding: 4px 12px; border-radius: 999px;
        background: linear-gradient(90deg, rgba(168,104,34,.88), rgba(214,148,56,.88));
        border: 1px solid rgba(255,226,158,.95); color: #fffaf0; font-weight: 700;
        box-shadow: 0 3px 16px rgba(214,142,48,.48);
        animation: coverFlash .52s ease-in-out infinite alternate;
      }
      #fishbar.land.harpoon .tag .cap.land {
        background: rgba(28,18,8,.72); border-color: rgba(255,232,176,.9); color: #ffe8ad;
      }
      #fishbar.land.gaff .tag {
        padding: 4px 12px; border-radius: 999px;
        background: linear-gradient(90deg, rgba(30,78,118,.88), rgba(54,118,162,.88));
        border: 1px solid rgba(196,234,255,.92); color: #f4fbff; font-weight: 700;
        box-shadow: 0 3px 15px rgba(58,138,192,.44);
        animation: coverFlash .56s ease-in-out infinite alternate;
      }
      #fishbar.land.gaff .tag .cap.land {
        background: rgba(10,24,38,.72); border-color: rgba(198,236,255,.88); color: #dff4ff;
      }
      #hud.portrait #fight .pump-badge { display: none; }
      @keyframes pumpCue { from { transform: translateY(0); } to { transform: translateY(1.5px); } }
      @keyframes coverFlash { from { opacity: .86; transform: scale(.992); } to { opacity: 1; transform: scale(1.012); } }
    `;
    document.head.appendChild(st);
  }

  /* ---------- the instrument card ---------- */
  const dial = document.createElementNS(NS, 'svg');
  dial.setAttribute('viewBox', '0 0 220 120');
  dial.setAttribute('class', 'dial');
  let ticks = '';
  for (let i = 0; i <= 10; i++) {
    const long = i % 5 === 0;
    const [x0, y0] = pt(i / 10, long ? 70 : 74), [x1, y1] = pt(i / 10, 80);
    ticks += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="rgba(245,242,234,${long ? 0.6 : 0.3})" stroke-width="${long ? 2 : 1.2}"/>`;
  }
  dial.innerHTML = `
    <path d="${arc(0, 1, R)}" stroke="rgba(245,242,234,.14)" stroke-width="10" fill="none" stroke-linecap="round"/>
    <path d="${arc(0, 0.7, R)}" stroke="rgba(128,206,160,.55)" stroke-width="10" fill="none" stroke-linecap="round"/>
    <path d="${arc(0.7, 0.85, R)}" stroke="rgba(240,190,90,.7)" stroke-width="10" fill="none"/>
    <path d="${arc(0.85, 1, R)}" stroke="rgba(228,84,62,.85)" stroke-width="10" fill="none" stroke-linecap="round"/>
    <path class="live" d="${arc(0, 0.001, R)}" stroke="#f5f2ea" stroke-width="3" fill="none" stroke-linecap="round" opacity=".9"/>
    ${ticks}
    <path class="drag" d="M0 0 L-5 -9 L5 -9 Z" fill="#f0be5a"/>
    <line class="needle" x1="${CX}" y1="${CY}" x2="${CX}" y2="${CY - 66}" stroke="#f5f2ea" stroke-width="3" stroke-linecap="round"/>
    <circle cx="${CX}" cy="${CY}" r="6" fill="#f5f2ea"/>`;
  const num = h('div', { class: 'num' });
  const cap = h('div', { class: 'cap' });
  const dialBox = h('div', { class: 'dialbox' }, dial, num, cap);
  // line out: metres, a bar against the spool (or the pole's reach), and "giving line" while the drag slips
  const lineRow = h('div', { class: 'row line' }, h('span', { class: 'k' }), h('b', {}), h('span', { class: 'spool' }, h('i')), h('em', {}));
  const reelRow = h('div', { class: 'row reel' }, h('span', { class: 'k' }), h('span', { class: 'dots' }), h('span', { class: 'drag' }));
  // steering: the fish's way across and the rod's lean, on one short strip
  const steer = h('div', { class: 'row steer' }, h('span', { class: 'k' }), h('span', { class: 'strip' }, h('i', { class: 'fish' }), h('i', { class: 'rod' })), h('em', {}));
  // leader abrasion against underwater cover (0..100%)
  const abrasionRow = h('div', { class: 'row abrasion hidden' }, h('span', { class: 'k' }), h('b', {}), h('span', { class: 'spool' }, h('i')));
  const pumpBadge = h('div', { class: 'pump-badge' });
  const feel = h('div', { class: 'feel' });
  const card = h('div', { id: 'fight', class: 'shadowed' }, dialBox, h('div', { class: 'rows' }, lineRow, reelRow, steer, abrasionRow), pumpBadge, feel);

  /* ---------- the fish bar ---------- */
  const coverTxt = h('div', { class: 'cover-txt' });
  const coverTurnFill = h('i');
  const coverAlert = h('div', { class: 'cover-alert' }, coverTxt, h('div', { class: 'turn-bar' }, coverTurnFill));
  const fishbar = h('div', { id: 'fishbar' },
    h('div', { class: 'nm' }),
    h('div', { class: 'bar' }, h('i', { class: 'ghost' }), h('i', { class: 'fill' })),
    h('div', { class: 'tag' }, h('span', { class: 'arrow' }), h('span', { class: 'txt' }), h('kbd', { class: 'cap land' })),
    coverAlert);
  // the red rim of danger: opacity follows how close the line is to breaking
  const edge = h('div', { id: 'dangeredge' });

  let ghost = 1, seen = false, runT = 0, landed0 = false, tired0 = false, sx = null, vx = 0, feelKg = 0, onBeat = null;
  let pumpHoldT = 0, heldPumpCls = 'pump-badge', heldPumpTxt = '';
  let tagHoldT = 0, heldTagTxt = '', heldArrowTxt = '';
  const F = { card, fishbar, edge };
  // the beats of a fight, each said once: 'tiring' when its strength first runs low, 'land' when it can be landed
  F.onBeat = (fn) => { onBeat = fn; };
  F.hooked = (c) => { feelKg = c.kind === 'shiba' ? c.fakeKg : c.weightKg * (0.8 + Math.random() * 0.4); };
  F.run = () => { runT = 1.3; fishbar.classList.remove('kick'); void fishbar.offsetWidth; fishbar.classList.add('kick'); };
  F.reset = () => {
    card.classList.remove('on'); fishbar.classList.remove('on', 'land', 'harpoon', 'gaff', 'tiring', 'run', 'big', 'kick');
    coverAlert.classList.remove('on');
    abrasionRow.classList.add('hidden');
    pumpBadge.textContent = ''; pumpBadge.className = 'pump-badge';
    pumpHoldT = 0; heldPumpTxt = ''; tagHoldT = 0; heldTagTxt = ''; heldArrowTxt = '';
    if (game && game._snagRing) game._snagRing.group.visible = false;
    edge.style.opacity = 0; ghost = 1; seen = false; runT = 0; landed0 = false; tired0 = false; sx = null, vx = 0;
  };

  F.update = (m, dt, W, H) => {
    const f = m && m.fight;
    if (!f || m.state !== 'fight' || game.state !== 'play') { if (card.classList.contains('on') || fishbar.classList.contains('on')) F.reset(); return; }
    const Z = zh();
    const tai = f.dragKg == null;
    card.classList.add('on');
    card.classList.toggle('pole', tai);
    /* dial */
    const v = clamp(f.tension / f.lineKg, 0, 1.1);
    const a = ang(Math.min(v, 1.02));
    const nd = dial.querySelector('.needle');
    nd.setAttribute('x2', (CX + Math.cos(a) * 66).toFixed(1)); nd.setAttribute('y2', (CY - Math.sin(a) * 66).toFixed(1));
    dial.querySelector('.live').setAttribute('d', arc(0, Math.max(0.002, Math.min(v, 1)), R));
    const dv = clamp((f.dragKg != null ? f.dragKg : f.lineKg * 0.65) / f.lineKg, 0, 1);
    const [dx, dy] = pt(dv, R + 9);
    dial.querySelector('.drag').setAttribute('transform', `translate(${dx.toFixed(1)},${dy.toFixed(1)}) rotate(${(90 - ang(dv) * 180 / Math.PI).toFixed(1)})`);
    dial.querySelector('.drag').style.display = tai ? 'none' : '';
    const danger = clamp((v - 0.72) / 0.28, 0, 1);
    card.classList.toggle('hot', v > 0.85);
    card.classList.toggle('crit', (f.overT || 0) > 0.02 || v > 0.98);
    num.innerHTML = `${f.tension.toFixed(f.tension < 10 ? 1 : 0)}<small>/ ${f.lineKg} kg</small>`;
    cap.textContent = v > 0.98 ? (Z ? '要断了！松手' : 'Breaking! Ease off') : v > 0.85 ? (Z ? '拉力太大' : 'Too much') : (Z ? '拉力' : 'Tension');
    edge.style.opacity = (danger * danger * 0.85).toFixed(3);
    /* line out */
    const out = f.dist + (tai ? 0 : 1.5);
    lineRow.querySelector('.k').textContent = Z ? '出线' : 'Line out';
    lineRow.querySelector('b').textContent = `${out.toFixed(1)} m`;
    const frac = clamp(f.dist / f.maxDist, 0, 1);
    lineRow.querySelector('.spool i').style.width = `${(frac * 100).toFixed(1)}%`;
    lineRow.classList.toggle('low', frac > 0.7);
    lineRow.classList.toggle('pay', !!f.paying);
    lineRow.querySelector('em').textContent = f.paying ? (Z ? '放线中' : 'Giving line') : frac > 0.7 ? (tai ? (Z ? '竿够不着了' : 'Out of reach') : (Z ? '线快没了' : 'Spool low')) : '';
    /* reel speed (or lift) and drag */
    const g = game.reelGear || 1;
    reelRow.querySelector('.k').textContent = tai ? (Z ? '扬竿力度' : 'Lift') : (Z ? '收线速度' : 'Reel');
    reelRow.querySelector('.dots').innerHTML = [1, 2, 3, 4, 5].map((k) => `<i class="${k <= g ? 'on' : ''}"></i>`).join('');
    reelRow.querySelector('.drag').innerHTML = tai ? '' : `${Z ? '泄力' : 'Drag'} <b>${(m.drag != null ? m.drag : f.dragKg).toFixed(1)}</b> kg`;
    /* steering: lateral -1.2..1.2 for the fish, the mouse for the rod */
    const fishX = clamp((f.lateral || 0) / 1.2, -1, 1), rodX = clamp((game.input.nx || 0) * 1.4, -1, 1);
    steer.querySelector('.k').textContent = Z ? '侧压' : 'Side';
    steer.querySelector('.fish').style.left = `${50 + fishX * 44}%`;
    steer.querySelector('.rod').style.left = `${50 + rodX * 44}%`;
    const good = (f.sidePress || 0) > 0.2;
    steer.classList.toggle('good', good);
    steer.querySelector('em').textContent = good ? (Z ? '压对了' : 'Turning it') : Math.abs(fishX) > 0.3 ? (Z ? '往反方向压' : 'Lean the other way') : '';
    const c = f.c;
    feel.textContent = f.t > 1.2 ? (c.kind === 'shiba'
      ? (Z ? `${SPECIALS.shiba.fakeZh} 约 ${c.fakeKg} kg` : `${SPECIALS.shiba.fakeEn}, about ${c.fakeKg} kg`)
      : (Z ? `手感 约 ${feelKg.toFixed(feelKg < 10 ? 1 : 0)} kg` : `Feels like ${feelKg.toFixed(feelKg < 10 ? 1 : 0)} kg`)) : '';

    /* leader abrasion row (0..100%) */
    const abr = clamp(f.abrasion || 0, 0, 1);
    const showAbr = abr > 0.004 || !!f.coverTarget || !!f.inCover;
    abrasionRow.classList.toggle('hidden', !showAbr);
    abrasionRow.classList.toggle('scraping', !!f.inCover);
    if (showAbr) {
      const abrPct = Math.round(abr * 100);
      abrasionRow.querySelector('.k').textContent = Z ? '磨线' : 'Chafe';
      abrasionRow.querySelector('b').textContent = `${abrPct}%`;
      abrasionRow.querySelector('.spool i').style.width = `${abrPct}%`;
    }

    /* Calm, non-flickering Pump + Wind rhythm pill (>= 2.0s dwell lock unless urgent overload) */
    pumpHoldT = Math.max(0, pumpHoldT - dt);
    const showPump = !tai && !!f.usePump && !f.canLand && (c.weightKg >= 1.8 || f.pumpLift || f.dualCoop || f.windWindow || f.grinding);
    if (showPump) {
      let wantCls = 'pump-badge', wantTxt = '';
      let urgentPump = false;
      if (f.grinding) {
        wantCls += ' grind';
        wantTxt = Z ? '● 红区过载 · 松开左键' : '● Red Zone · Release LMB';
        urgentPump = true;
      } else if (f.dualCoop) {
        wantCls += ' wind';
        wantTxt = Z ? '◆ 双键连携 · 自动抽收中' : '◆ Dual-Hold · Auto Pump & Wind';
      } else if (f.windWindow && game.input && game.input.down) {
        wantCls += ' wind';
        wantTxt = Z ? '▼ 压竿快收 2×' : '▼ Fast Wind 2×';
      } else if (f.pumpTopped || (!f.pumpLift && (f.windWindow || (f.pumpSlack || 0) > 0.025))) {
        wantCls += ' drop';
        wantTxt = Z ? '▼ 松右键 · 按左键快收' : '▼ Drop & Hold LMB';
      } else if (f.pumpLift) {
        wantCls += ' lifting';
        wantTxt = Z ? '▲ 扬竿拔鱼中' : '▲ Pumping Up';
      } else {
        wantCls += ' up';
        wantTxt = Z ? '▲ 右键拔鱼 · 左键收线' : '▲ RMB Pump · LMB Reel';
      }
      if (!heldPumpTxt || urgentPump || pumpHoldT <= 0) {
        if (wantTxt !== heldPumpTxt) {
          heldPumpCls = wantCls;
          heldPumpTxt = wantTxt;
          pumpHoldT = urgentPump ? 1.4 : 2.1;
        }
      }
      if (pumpBadge.className !== heldPumpCls) pumpBadge.className = heldPumpCls;
      if (pumpBadge.textContent !== heldPumpTxt) pumpBadge.textContent = heldPumpTxt;
    } else if (pumpBadge.textContent) {
      pumpBadge.textContent = '';
      pumpBadge.className = 'pump-badge';
      heldPumpTxt = '';
    }

    /* fish bar (calm >= 2.2s dwell lock so text never flashes unreadably fast) */
    const big = c.kind === 'shiba' ? true : c.weightKg >= 2.5 || (c.rarity || 0) >= 3;
    if (!seen && f.dist < 6 && f.depthFrac < 0.5) seen = true;
    const name = c.kind === 'fish' && seen ? L(SPECIES[c.id]) : c.kind === 'shiba' && seen ? L(SPECIALS.shiba) : (Z ? '水下有货' : 'Fish on');
    const nm = fishbar.querySelector('.nm');
    const nmHtml = `${big ? `<b>${Z ? '大鱼' : 'Big'}</b>` : ''}<span>${name}</span>`;
    if (nm._h !== nmHtml) { nm.innerHTML = nmHtml; nm._h = nmHtml; }
    const st = clamp(f.stamina, 0, 1);
    ghost = Math.max(st, ghost - 0.22 * dt);
    fishbar.querySelector('.fill').style.width = `${(st * 100).toFixed(1)}%`;
    fishbar.querySelector('.ghost').style.width = `${(ghost * 100).toFixed(1)}%`;
    if (m.fishPos && game.camera) {
      const q = m.fishPos.clone().project(game.camera);
      const x = q.x * W * 0.5;
      if (sx != null) vx = vx * 0.85 + ((x - sx) / Math.max(dt, 1e-3)) * 0.15;
      sx = x;
    }
    runT = Math.max(0, runT - dt);
    tagHoldT = Math.max(0, tagHoldT - dt);
    const tiring = !f.canLand && (st < 0.32);
    const running = runT > 0 || (f.behaviour === 'run' && st > 0.25);
    const landTool = f.canLand
      ? (game.landingToolFor ? game.landingToolFor(c) : (game.canSwing && game.canSwing(c) ? 'swing' : 'net'))
      : null;
    const tag = fishbar.querySelector('.txt'), arrow = fishbar.querySelector('.arrow'), key = fishbar.querySelector('.cap.land');

    let nextTag = '', nextArrow = '', nextKey = '', urgentTag = false;
    const isTouch = !!(game.input && game.input.touch);
    if (f.canLand) {
      if (landTool === 'harpoon') {
        nextTag = isTouch
          ? (Z ? '【鱼叉】巨物翻白 · 点按钮刺鱼叉' : '[Harpoon] Giant spent · Tap Harpoon')
          : (Z ? '【鱼叉】巨物翻白 · 按空格刺鱼叉' : '[Harpoon] Giant spent · Press Space');
        nextKey = isTouch ? (Z ? '投掷鱼叉' : 'Harpoon') : (Z ? '空格' : 'Space');
      } else if (landTool === 'gaff') {
        nextTag = isTouch
          ? (Z ? '【搭钩】大鱼靠岸 · 点按钮下搭钩' : '[Gaff] Big fish close · Tap Gaff')
          : (Z ? '【搭钩】大鱼靠岸 · 按空格下搭钩' : '[Gaff] Big fish close · Press Space');
        nextKey = isTouch ? (Z ? '下搭钩' : 'Gaff') : (Z ? '空格' : 'Space');
      } else if (landTool === 'swing') {
        nextTag = isTouch
          ? (Z ? '乏了 · 点按钮飞鱼上岸' : 'Spent · Tap Swing')
          : (Z ? '乏了 · 按空格飞鱼上岸' : 'Spent · Press Space to swing');
        nextKey = isTouch ? (Z ? '飞鱼上岸' : 'Swing') : (Z ? '空格' : 'Space');
      } else {
        nextTag = isTouch
          ? (Z ? '翻白了 · 点按钮下抄网' : 'Spent · Tap Net')
          : (Z ? '翻白了 · 按空格下抄网' : 'Spent · Press Space to net');
        nextKey = isTouch ? (Z ? '下抄网' : 'Net') : (Z ? '空格' : 'Space');
      }
      urgentTag = true;
    } else if (v > 0.92) {
      nextTag = Z ? '【红区】拉力过载 · 松手放线' : '[Red Zone] Ease off!';
      urgentTag = true;
    } else if (f.behaviour === 'jump') {
      nextTag = Z ? '跃出水面 · 松手护线' : 'Jumping · Ease off';
      urgentTag = true;
    } else if (tiring) {
      nextTag = Z ? '体力见底 · 往近处收' : 'Tiring · Lead it close';
    } else if (running) {
      nextArrow = Math.abs(vx) > W * 0.02 ? (vx > 0 ? '→' : '←') : '';
      nextTag = Z ? '发力冲刺 · 顺势卸力' : 'Running · Let drag work';
    } else {
      nextTag = Z ? '稳住竿角 · 消耗体力' : 'Steady rod · Tire it out';
    }
    if (!heldTagTxt || urgentTag || tagHoldT <= 0) {
      if (nextTag !== heldTagTxt || urgentTag) {
        heldTagTxt = nextTag;
        heldArrowTxt = nextArrow;
        tagHoldT = urgentTag ? 1.2 : 2.4;
      }
    }
    if (tag.textContent !== heldTagTxt) tag.textContent = heldTagTxt;
    if (arrow.textContent !== heldArrowTxt) arrow.textContent = heldArrowTxt;
    if (key.textContent !== nextKey) key.textContent = nextKey;

    /* Clear, Directional Structure Escape Banner (4x slower chafe + explicit left/right arrow) */
    const covActive = !f.canLand && (!!f.coverTarget || !!f.inCover);
    coverAlert.classList.toggle('on', covActive);
    if (covActive) {
      const dirWord = (f.coverSide || 1) < 0 ? (Z ? '← 鼠标往左带' : '← Pull Left') : (Z ? '→ 鼠标往右带' : '→ Pull Right');
      const liftWord = tai ? (Z ? '按住左键抬竿' : 'Hold LMB') : (Z ? '按住右键扬竿' : 'Hold RMB');
      const alertMsg = f.inCover
        ? (Z ? `${dirWord} + ${liftWord} · 拔出障碍区！` : `${dirWord} + ${liftWord} · Pull clear!`)
        : (Z ? `鱼窜向障碍 · ${dirWord} + ${liftWord}！` : `Bolting to snag · ${dirWord} + ${liftWord}!`);
      if (coverTxt.textContent !== alertMsg) coverTxt.textContent = alertMsg;
      const turnProg = f.coverTarget ? clamp((f.coverTarget.turnT || 0) / Math.max(0.2, f.coverTarget.turnNeed || 1.0), 0, 1) : 0;
      const escProg = clamp(f.escapeProg || 0, 0, 1);
      const prog = Math.max(turnProg, escProg);
      coverTurnFill.style.width = `${(prog * 100).toFixed(1)}%`;
    }
    fishbar.classList.toggle('big', big);
    fishbar.classList.toggle('tiring', tiring);
    fishbar.classList.toggle('land', !!f.canLand);
    fishbar.classList.toggle('harpoon', landTool === 'harpoon');
    fishbar.classList.toggle('gaff', landTool === 'gaff');
    fishbar.classList.toggle('run', running && !tiring && !f.canLand);
    fishbar.classList.add('on');
    if (f.canLand && !landed0) { landed0 = true; onBeat && onBeat('land'); }
    if (!f.canLand) landed0 = false;
    if (tiring && !tired0) { tired0 = true; onBeat && onBeat('tiring'); }
  };
  return F;
}
