/* The two docks.

   water — down the right-hand side, what you do with the rod in hand: chum, the float, the
           tackle box, the bait bucket, the blast. A column of buttons.
   desk  — under the purse in the top-right corner, the places you leave the water for: the
           review desk, today's tasks, the tournament, the shop, the log, the tank, the camera,
           the chart and the settings. A row of larger buttons, wrapping.

   Every button says what it is in words. The icon is there to find it again at a glance, not
   to be a riddle, so the label is always on screen — beside the icon where there is width,
   under it where there is not. A count rides at the end of the label, never over the glyph.
   What does not fit folds into a "more" button that opens the rest as a labelled list.

   createRail(h, { id, axis: 'col' | 'row', onAction, lang }) -> dock
   dock.add({ id, group, order, icon, label, run, count, hot, when, key })
   label/count/hot/when are functions, read fresh every time the dock is drawn. */

export const RAIL_GROUPS = ['fish', 'desk', 'bag', 'sys'];
const FOLD_ORDER = ['bag', 'sys', 'desk', 'fish'];
const MORE = '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5.5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="18.5" cy="12" r="1.8"/></svg>';
const GROUP_NAME = { fish: ['钓鱼', 'Fishing'], desk: ['质检与任务', 'Desk'], bag: ['店与收藏', 'Shop and log'], sys: ['系统', 'System'] };

export function createRail(h, { id = 'rail', axis = 'col', onAction, lang }) {
  const el = h('div', { id, class: `dock ${axis}`, role: 'toolbar' });
  const more = h('div', { id: `${id}more`, class: 'paper dockmore hidden', role: 'menu' });
  const specs = new Map();
  let room = 9999;                       // height for a column, width for a row
  let sig = '';                          // what the dock last drew
  const zh = () => lang() !== 'en';

  const R = { el, more, axis };
  R.add = (spec) => { specs.set(spec.id, { order: 50, group: 'fish', ...spec }); };
  R.remove = (id2) => { specs.delete(id2); };
  R.has = (id2) => specs.has(id2);

  const live = () => [...specs.values()].filter((s) => !s.when || s.when()).sort((a, b) => a.order - b.order);
  const byGroup = (list) => RAIL_GROUPS.map((g) => [g, list.filter((s) => s.group === g)]).filter(([, l]) => l.length);

  function button(s) {
    const label = s.label();
    const count = s.count ? s.count() : null;
    const hot = s.hot ? s.hot() : false;
    return h('button', {
      class: `act${hot ? ' hot' : ''}`, 'data-act': s.id, title: s.key ? `${label} (${s.key})` : label,
      onclick: () => onAction(s)
    },
    h('span', { class: 'ic', html: s.icon }),
    h('span', { class: 'lbl' }, label, count != null && count !== 0 ? h('b', { class: 'n' }, count > 99 ? '99+' : String(count)) : null));
  }

  // the list the folded buttons open into
  function paintMore(groups) {
    more.innerHTML = '';
    for (const [g, list] of groups) {
      more.append(h('div', { class: 'grp' }, GROUP_NAME[g][zh() ? 0 : 1]));
      for (const s of list) {
        const count = s.count ? s.count() : null;
        more.append(h('button', { class: 'item', role: 'menuitem', onclick: () => { R.closeMore(); onAction(s); } },
          h('span', { class: 'ic', html: s.icon }), h('span', { class: 't' }, s.label()), count ? h('span', { class: 'n' }, count > 99 ? '99+' : String(count)) : null));
      }
    }
  }
  R.closeMore = () => { more.classList.add('hidden'); el.classList.remove('more-open'); };
  document.addEventListener('pointerdown', (e) => {
    if (!more.classList.contains('hidden') && !more.contains(e.target) && !e.target.closest(`#${id} .act.more`)) R.closeMore();
  }, true);

  function draw(shown, foldedGroups) {
    el.innerHTML = '';
    for (const [g, l] of shown) el.append(h('div', { class: `grp g-${g}` }, ...l.map(button)));
    if (foldedGroups.length) {
      const anyCount = foldedGroups.some(([, l]) => l.some((s) => s.count && s.count()));
      const mb = h('button', { class: `act more${anyCount ? ' hot' : ''}`, onclick: () => {
        if (more.classList.contains('hidden')) { paintMore(foldedGroups); more.classList.remove('hidden'); el.classList.add('more-open'); } else R.closeMore();
      } }, h('span', { class: 'ic', html: MORE }), h('span', { class: 'lbl' }, zh() ? '更多' : 'More'));
      el.append(h('div', { class: 'grp g-more' }, mb));
      if (!more.classList.contains('hidden')) paintMore(foldedGroups);
    } else R.closeMore();
  }

  /* Draw it, then fold until it fits the room it was given. The plans go from "everything" to
     "one group and a more button": whole groups fold first, then the tail of the last group. */
  R.render = () => {
    const groups = byGroup(live());
    if (!groups.length) { el.innerHTML = ''; sig = ''; return; }
    // the dock is redrawn on every toast and bucket change: when nothing it shows has changed,
    // leave the buttons alone (rebuilding them restarts their hover and press transitions,
    // which reads as the dock flickering)
    const s2 = `${room}|${zh()}|${el.classList.contains('tiny')}|${el.classList.contains('coarse')}|` + groups.map(([g, l]) => g + ':' + l.map((s) => `${s.id},${s.label()},${s.count ? s.count() : ''},${s.hot ? s.hot() : ''}`).join(';')).join('/');
    if (s2 === sig && el.childElementCount) return;
    sig = s2;
    const plans = [[groups, []]];
    const fold = new Set();
    let shown = groups;
    for (const g of FOLD_ORDER) {
      if (shown.length <= 1) break;
      if (!shown.some(([k]) => k === g)) continue;
      fold.add(g);
      shown = groups.filter(([k]) => !fold.has(k));
      plans.push([shown, groups.filter(([k]) => fold.has(k))]);
    }
    const [g1, l1] = shown[0] || ['fish', []];
    for (let keep = l1.length - 1; keep >= 1; keep--) {
      plans.push([[[g1, l1.slice(0, keep)]], [[g1, l1.slice(keep)], ...groups.filter(([k]) => fold.has(k))]]);
    }
    const size = () => (axis === 'col' ? el.offsetHeight : el.offsetWidth);
    let k = 0;
    draw(...plans[k]);
    while (size() > room + 1 && k < plans.length - 1) draw(...plans[++k]);
    R.folded = plans[k][1].reduce((a, [, l]) => a + l.length, 0);
  };
  // the room the dock may take: height for the column, width for the row
  R.fit = (n) => { if (Math.abs(n - room) > 2) { room = n; R.render(); } };
  return R;
}
