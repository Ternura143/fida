/* Semantic HUD action docks (zero hidden "More" menus).

   metabar — top-right utility capsule under the ledger: [地图] · [拍照] · [设置].
   rail    — right-side two-block column:
               1. g-fish (作钓操作组): [钓具箱] · [打窝 (N)] · [雷管 (N)]
               2. g-grow (收获与养成组): [鱼塘/缸] · [图鉴] · [渔具店] · [任务/赛] · [质检]

   Every button displays its icon and concise label together. Zero-count consumables dim softly
   instead of shouting or vanishing; claimable quests light a soft golden dot.

   createRail(h, { id, axis: 'col' | 'row', onAction, lang }) -> dock
   dock.add({ id, group, order, icon, label, run, count, showZero, muted, hot, goldDot, alertDot, when, key }) */

export const RAIL_GROUPS = ['sys', 'fish', 'grow', 'desk', 'bag'];

export function createRail(h, { id = 'rail', axis = 'col', onAction, lang }) {
  const el = h('div', { id, class: `dock ${axis}`, role: 'toolbar' });
  const more = h('div', { id: `${id}more`, class: 'dockmore hidden', 'aria-hidden': 'true' });
  const specs = new Map();
  let room = 9999;
  let sig = '';
  const zh = () => lang() !== 'en';

  const R = { el, more, axis, folded: 0 };
  R.add = (spec) => { specs.set(spec.id, { order: 50, group: 'fish', ...spec }); };
  R.remove = (id2) => { specs.delete(id2); };
  R.has = (id2) => specs.has(id2);
  R.closeMore = () => { more.classList.add('hidden'); el.classList.remove('more-open'); };

  const live = () => [...specs.values()].filter((s) => !s.when || s.when()).sort((a, b) => a.order - b.order);
  const byGroup = (list) => RAIL_GROUPS.map((g) => [g, list.filter((s) => s.group === g)]).filter(([, l]) => l.length);

  function button(s) {
    const label = s.label();
    const rawCount = s.count ? s.count() : null;
    const hasCount = s.showZero ? rawCount != null : (rawCount != null && rawCount !== 0);
    const countNum = hasCount ? Number(rawCount) || 0 : null;
    const muted = s.muted ? !!s.muted() : (s.showZero && countNum === 0);
    const hot = s.hot ? !!s.hot() : false;
    const gold = hot && !!s.goldDot;
    const alert = s.alertDot ? !!s.alertDot() : false;
    const cls = [
      'act',
      hot ? 'hot' : '',
      gold ? 'gold' : '',
      muted ? 'muted' : ''
    ].filter(Boolean).join(' ');

    return h('button', {
      type: 'button',
      class: cls,
      'data-act': s.id,
      title: s.key ? `${label} (${s.key})` : label,
      onclick: () => onAction(s)
    },
    h('span', { class: 'ic', html: s.icon }),
    h('span', { class: 'lbl' },
      label,
      hasCount ? h('b', { class: `n${countNum === 0 ? ' n-zero' : ''}` }, countNum > 99 ? '99+' : String(countNum)) : null),
    gold ? h('i', { class: 'gdot', 'aria-hidden': 'true' }) : null,
    alert ? h('i', { class: 'gdot alert', 'aria-hidden': 'true' }) : null);
  }

  R.render = () => {
    const groups = byGroup(live());
    if (!groups.length) { el.innerHTML = ''; sig = ''; return; }
    const s2 = `${zh()}|${el.classList.contains('tiny')}|${el.classList.contains('coarse')}|` +
      groups.map(([g, l]) => g + ':' + l.map((s) => {
        const c = s.count ? s.count() : '';
        const m = s.muted ? (s.muted() ? 1 : 0) : '';
        const ht = s.hot ? (s.hot() ? 1 : 0) : '';
        const ad = s.alertDot ? (s.alertDot() ? 1 : 0) : '';
        return `${s.id},${s.label()},${c},${m},${ht},${ad}`;
      }).join(';')).join('/');
    if (s2 === sig && el.childElementCount) return;
    sig = s2;
    el.innerHTML = '';
    for (const [g, l] of groups) {
      el.append(h('div', { class: `grp g-${g}`, 'data-grp': g }, ...l.map(button)));
    }
  };

  /* Constrain max dimension smoothly without ever hiding buttons behind a secondary "More" menu:
     if a very short or narrow viewport is smaller than the natural stack, the dock scrolls cleanly. */
  R.fit = (n) => {
    const lim = Math.max(48, Math.round(n));
    if (Math.abs(lim - room) <= 1) return;
    room = lim;
    if (axis === 'col') {
      el.style.maxHeight = `${lim}px`;
    } else {
      el.style.maxWidth = `${lim}px`;
    }
  };

  return R;
}
