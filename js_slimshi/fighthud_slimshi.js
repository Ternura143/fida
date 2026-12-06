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
  const feel = h('div', { class: 'feel' });
  const card = h('div', { id: 'fight', class: 'shadowed' }, dialBox, h('div', { class: 'rows' }, lineRow, reelRow, steer), feel);

  /* ---------- the fish bar ---------- */
  const fishbar = h('div', { id: 'fishbar' },
    h('div', { class: 'nm' }),
    h('div', { class: 'bar' }, h('i', { class: 'ghost' }), h('i', { class: 'fill' })),
    h('div', { class: 'tag' }, h('span', { class: 'arrow' }), h('span', { class: 'txt' }), h('kbd', { class: 'cap land' })));
  // the red rim of danger: opacity follows how close the line is to breaking
  const edge = h('div', { id: 'dangeredge' });

  let ghost = 1, seen = false, runT = 0, landed0 = false, tired0 = false, sx = null, vx = 0, feelKg = 0, onBeat = null;
  const F = { card, fishbar, edge };
  // the beats of a fight, each said once: 'tiring' when its strength first runs low, 'land' when it can be landed
  F.onBeat = (fn) => { onBeat = fn; };
  F.hooked = (c) => { feelKg = c.kind === 'shiba' ? c.fakeKg : c.weightKg * (0.8 + Math.random() * 0.4); };
  F.run = () => { runT = 1.3; fishbar.classList.remove('kick'); void fishbar.offsetWidth; fishbar.classList.add('kick'); };
  F.reset = () => {
    card.classList.remove('on'); fishbar.classList.remove('on', 'land', 'tiring', 'run', 'big', 'kick');
    edge.style.opacity = 0; ghost = 1; seen = false; runT = 0; landed0 = false; tired0 = false; sx = null; vx = 0;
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

    /* fish bar */
    const big = c.kind === 'shiba' ? true : c.weightKg >= 2.5 || (c.rarity || 0) >= 3;
    if (!seen && f.dist < 6 && f.depthFrac < 0.5) seen = true;
    const name = c.kind === 'fish' && seen ? L(SPECIES[c.id]) : c.kind === 'shiba' && seen ? L(SPECIALS.shiba) : (Z ? '看不清的鱼' : 'Something heavy');
    const nm = fishbar.querySelector('.nm');
    const nmHtml = `${big ? `<b>${Z ? '大鱼' : 'Big fish'}</b>` : ''}<span>${name}</span>`;
    if (nm._h !== nmHtml) { nm.innerHTML = nmHtml; nm._h = nmHtml; }
    const st = clamp(f.stamina, 0, 1);
    ghost = Math.max(st, ghost - 0.22 * dt);       // the lost strength drains away behind the bar
    fishbar.querySelector('.fill').style.width = `${(st * 100).toFixed(1)}%`;
    fishbar.querySelector('.ghost').style.width = `${(ghost * 100).toFixed(1)}%`;
    // which way it is going on screen, from where the fish projects, smoothed
    if (m.fishPos && game.camera) {
      const q = m.fishPos.clone().project(game.camera);
      const x = q.x * W * 0.5;
      if (sx != null) vx = vx * 0.85 + ((x - sx) / Math.max(dt, 1e-3)) * 0.15;
      sx = x;
    }
    runT = Math.max(0, runT - dt);
    const tiring = !f.canLand && (st < 0.32);
    const running = runT > 0 || (f.behaviour === 'run' && st > 0.25);
    const swing = f.canLand && game.canSwing && game.canSwing(c);
    const tag = fishbar.querySelector('.txt'), arrow = fishbar.querySelector('.arrow'), key = fishbar.querySelector('.cap.land');
    // a phone has room for a few words only: the same thing, said shorter
    const sm = W < 520;
    if (f.canLand) {
      tag.textContent = swing ? (Z ? (sm ? '没劲了 · 飞鱼' : '没劲了 · 直接飞鱼上岸') : (sm ? 'Spent · swing' : 'Spent · swing it in'))
        : Z ? (sm ? '没劲了 · 抄网' : `没劲了 · 超过 ${game.liftKg ? game.liftKg().toFixed(1) : ''} kg 飞鱼上限，抄网`)
          : (sm ? 'Spent · net it' : `Spent · over the ${game.liftKg ? game.liftKg().toFixed(1) : ''} kg lift, net it`);
      key.textContent = game.input.touch ? (Z ? (swing ? '点“飞鱼”' : '点“抄网”') : (swing ? 'Tap Swing' : 'Tap Net')) : (Z ? '空格' : 'Space');
      arrow.textContent = '';
    } else if (tiring) {
      tag.textContent = f.dist > f.landDist + 2 ? (Z ? (sm ? '它累了 · 往脚下带' : '它累了 · 稳住，往脚下带') : (sm ? 'Tiring · lead it in' : 'It is tiring · steady, lead it in'))
        : (Z ? (sm ? '快没劲了' : '快没劲了 · 再收一点') : (sm ? 'Nearly spent' : 'Nearly spent · a little more'));
      key.textContent = ''; arrow.textContent = '';
    } else if (f.behaviour === 'jump') {
      tag.textContent = Z ? '跳了！松一松' : 'It jumped! Ease off'; key.textContent = ''; arrow.textContent = '';
    } else if (running) {
      const side = Math.abs(vx) > W * 0.02 ? (vx > 0 ? '→' : '←') : '';
      arrow.textContent = side;
      tag.textContent = f.paying ? (Z ? '在冲 · 让它拉走线' : 'Running · let it take line') : (Z ? '在冲 · 别硬顶' : 'Running · do not lock up');
      key.textContent = '';
    } else {
      arrow.textContent = '';
      tag.textContent = f.behaviour === 'dig' ? (Z ? '往底下钻' : 'Diving') : f.behaviour === 'rise' ? (Z ? '在往上走' : 'Coming up') : (Z ? '在和你较劲' : 'Holding');
      key.textContent = '';
    }
    fishbar.classList.toggle('big', big);
    fishbar.classList.toggle('tiring', tiring);
    fishbar.classList.toggle('land', !!f.canLand);
    fishbar.classList.toggle('run', running && !tiring && !f.canLand);
    fishbar.classList.add('on');
    if (f.canLand && !landed0) { landed0 = true; onBeat && onBeat('land'); }
    if (!f.canLand) landed0 = false;
    if (tiring && !tired0) { tired0 = true; onBeat && onBeat('tiring'); }
  };
  return F;
}
