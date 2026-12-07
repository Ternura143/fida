/* 饵鱼 and 活虾: catching bait, keeping it, and fishing it.

   Three things live here, all shared by every method:
     - the bait bucket (profile.baitBucket): live counts of small fish per species and the time
       each lot came in. A lot stays good for a while and then fades; one change of water a day
       brings the whole bucket back, for nothing.
     - the bait shop, the bucket and the rod shop panels (openBaitShop, openBucket, openRodShop),
       built on the interface's own modal and paper style.
     - self-hooking: a fish that takes the bait with no strike from the angler — the rig falling,
       drifting or waiting. Hunters on a moving lure take it hardest; still bait on the bottom is
       seldom taken by itself. The rate is per second and small (a few per hour, not per minute).

   What a live bait brings in is the content file's BAITFISH table, and the bite roll in
   profile_slimshi reads it; the fish log reads the learned copy (profile.learned) back to the
   player so collectors can target a species. */

import * as THREE from 'three';
import { bus, clamp } from './core_slimshi.js';
import { sfx } from './audio_slimshi.js';
import { SPECIES, BAITFISH, ROD_POWERS, MODES, rodPowerNear, MARKET } from './content_slimshi.js';
import { profile, save, selfHook, selfHookChance, liveBaitFor, bucketLife, bucketCount, bucketAdd, bucketTake, bucketStir, recordMarket } from './profile_slimshi.js';
import { buyRod, setGear, rodRatingFor } from './gear_slimshi.js';

const zh = () => profile.settings.lang === 'zh';
const name = (id) => { const s = SPECIES[id]; return s ? (zh() ? s.zh : s.en) : id; };
const fmt = (n) => Math.round(n).toLocaleString(zh() ? 'zh-CN' : 'en-US');

export const baitBucket = {
  /* everything in the bucket, as { id, n, life } with n the live count and life 0..1 until the
     next die-off */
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
  // the fish going in is heard: a splash in the bucket, bigger for a bag than for one
  add: (id, n = 1) => { const k = bucketAdd(id, n); if (k && sfx.bucketSplash) sfx.bucketSplash(Math.min(1, 0.35 + 0.08 * k), 0.35); return k; },
  take: (id) => bucketTake(id),
  stir: () => bucketStir(),
  /* can this catch go in the bucket as bait */
  asBait(c) {
    if (!c || !BAITFISH[c.id]) return false;
    return c.lengthCm <= (BAITFISH[c.id] || {}).maxCm;
  }
};

/* ---------- the bait on the hook ----------
   profile.liveBait is the species hooked (null = ordinary bait or a lure). A bait is used up by
   the fish that takes it (profile rollBite) rather than by the cast, so a cast that catches
   nothing costs nothing. The tai rig wants a fresh-water bait, the boat's live rig a sea one; a
   prawn does for both. */
export function hookLiveBait(id) {
  if (!id) { profile.liveBait = null; save(); bus.emit('bucket-changed'); return true; }
  if (baitBucket.count(id) < 1) return false;
  profile.liveBait = id; save();
  bus.emit('bucket-changed');
  return true;
}

export function liveBaitPull(baitId, fishId) {
  const b = BAITFISH[baitId];
  if (!b) return undefined;
  const e = b.eats[fishId];
  return e == null ? null : e;
}
/* the boat's live rig: a bait out of the bucket, as the catch shape the rig wants (a fish of
   the shop's average size, so the model has something real to swim) */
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
  return { kind: 'fish', id: r.id, look: sp ? sp.look : r.id, q: 50, lengthCm: Math.round(L * 10) / 10,
    weightKg: sp ? Math.round(sp.a * Math.pow(L, sp.b) / 10) / 100 : 0.05,
    rarity: sp ? sp.rarity : 0, power: sp ? sp.power : 0.2, run: sp ? sp.run : 0.3, jump: 0, at: Date.now() };
}
/* the tai rig: is there a fresh-water bait left in the bucket */
export function hasLiveBait(mode) {
  return baitBucket.list().some((r) => {
    const w = (BAITFISH[r.id] || {}).water;
    return r.n > 0 && (w === 'both' || w === (mode === 'sea' ? 'sea' : 'fresh'));
  });
}

/* ---------- what eats what, as the player has found out ----------
   learned[baitId] = [fish ids landed on that bait]. The fish log shows a species' baits from the
   other direction, and a bait's quarry only for what has been proved at the water. */
export function learn(fishId, baitId) {
  if (!fishId || !baitId || !BAITFISH[baitId]) return;
  profile.learned = profile.learned || {};
  const l = profile.learned[baitId] || [];
  if (!l.includes(fishId)) { l.push(fishId); profile.learned[baitId] = l; save(); }
}
export function knownEats(baitId) { return (profile.learned || {})[baitId] || []; }
export function knownBaits(fishId) {
  const out = [];
  for (const [b, l] of Object.entries(profile.learned || {})) if (l.includes(fishId)) out.push(b);
  return out;
}
/* the designed table (the shop's chart and the dev unlock read it; the player the learned copy) */
export function designedEats(baitId) { return Object.entries((BAITFISH[baitId] || {}).eats || {}).sort((a, b) => b[1] - a[1]); }

/* The fish log, one species: the live baits it takes, as the player has found out. A species
   that hunts shows the first bait it was landed on, then a ? for each bait designed for it that
   has not been proved yet, so a collector can see there is more to find. A fish that is itself
   bait also says what eats it. */
export function dexBaits(fishId, h) {
  const sp = SPECIES[fishId];
  if (!sp) return null;
  // nothing about a fish the player has not met yet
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
    // a predator the player has already landed on this bait is a known one
    ...asBait.map((f) => h('span', { class: knownEats(fishId).includes(f) ? 'known' : 'unk' }, nm(f))));
}

/* ---------- self-hooks ----------
   The rule is in profile_slimshi (selfHookChance / selfHook) because it is a catch rule: it is
   read by every method's bite funnel, the one place a bite is rolled. Here it is re-exported so
   the modes and the dev tools have one door. */

/* ---------- the panels ----------
   One modal with three tabs (bucket, shop, the chart); the same paper, cells and buttons as the
   tackle shop. The rod shop is a second modal over the same style. */
export function openBaitShop(ui) {
  if (ui && typeof ui.armory === 'function') return ui.armory('shop', 'baits');
  openBaitPanel(ui, 'shop');
}
export function openBucket(ui) {
  if (ui && typeof ui.armory === 'function') return ui.armory('mine', 'baits');
  openBaitPanel(ui, 'bucket');
}

/* one paper at a time: a panel opened from another (the shop, the tackle box) closes it first
   through its own close button, so the pause and the ledger are put back properly */
function closeOthers() {
  document.querySelectorAll('#ui .modal').forEach((m) => { const x = m.querySelector(':scope > .paper > .x'); if (x) x.click(); });
}
function openBaitPanel(ui, startTab) {
  closeOthers();
  const h = ui.h;
  let tab = startTab;
  ui.modal((p) => {
    const body = h('div', { class: 'bait-panel' });
    p.append(h('h2', {}, zh() ? '饵鱼 · 活饵' : 'Bait fish · live bait'), body);
    const paint = () => {
      body.innerHTML = '';
      body.append(h('div', { class: 'seg bait-tabs' },
        h('button', { class: tab === 'bucket' ? 'on' : '', onclick: () => { tab = 'bucket'; paint(); } }, zh() ? `饵桶 · ${baitBucket.total()} 条` : `Bucket · ${baitBucket.total()}`),
        h('button', { class: tab === 'shop' ? 'on' : '', onclick: () => { tab = 'shop'; paint(); } }, zh() ? '买活饵' : 'Buy bait'),
        h('button', { class: tab === 'market' ? 'on' : '', onclick: () => { tab = 'market'; paint(); } }, zh() ? '海鲜摊' : 'Market'),
        h('button', { class: tab === 'chart' ? 'on' : '', onclick: () => { tab = 'chart'; paint(); } }, zh() ? '哪种饵引什么鱼' : 'What eats what')));
      const box = h('div', { class: 'bait-body' });
      body.append(box);
      if (tab === 'bucket') bucketTab(ui, box, paint);
      else if (tab === 'shop') shopTab(ui, box, paint);
      else if (tab === 'market') marketTab(ui, box, paint);
      else chartTab(ui, box);
    };
    paint();
  }, { wide: true });
}

function bucketTab(ui, box, paint) {
  const h = ui.h;
  const rows = baitBucket.list();
  const on = profile.liveBait;
  box.append(h('p', { class: 'note' },
    zh() ? '饵桶有人用就一直活着：放鱼、取鱼或换水都会让它重新精神起来。放着二十分钟不管，会死掉一半，之后每二十分钟再死一半。换水不要钱。饵只在被鱼吃掉时才算用掉。'
         : 'A bucket in use stays alive: adding, taking or changing the water perks it up. Left alone for twenty minutes, half of it dies, and half again every twenty minutes after. Changing the water is free. A bait is only used up when a fish takes it.'));
  if (!rows.length) {
    box.append(h('p', { class: 'bait-empty' }, zh() ? '桶是空的。用串钩钓点小鱼，或者在这里买一袋。' : 'Empty. Catch small fish on a sabiki hook, or buy a bag here.'));
  } else {
    box.append(h('div', { class: 'bait-rows' }, rows.map((r) => {
      const eats = designedEats(r.id).slice(0, 3).map(([fid]) => name(fid));
      const known = knownEats(r.id);
      return h('div', { class: `bait-row ${on === r.id ? 'on' : ''}` },
        h('div', { class: 'nm' }, h('b', {}, name(r.id)), h('span', { class: 'lat' }, r.id)),
        h('div', { class: 'life', title: zh() ? '剩下的活力' : 'life left' }, h('i', { style: { width: `${Math.round(r.life * 100)}%`, background: r.life < 0.4 ? 'var(--seal)' : '' } })),
        h('div', { class: 'n' }, `×${r.n}`),
        h('div', { class: 'eats', title: zh() ? '上过钩的鱼' : 'landed on it' }, known.length ? (zh() ? `自己钓到过：${known.map(name).join('、')}` : `Proved: ${known.map(name).join(', ')}`) : (zh() ? `据说吃它的：${eats.join('、')}` : `Said to take it: ${eats.join(', ')}`)),
        h('button', { class: `btn ${on === r.id ? 'seal' : ''}`, onclick: () => {
          if (on === r.id) { profile.liveBait = null; save(); }
          else hookLiveBait(r.id);
          paint();
        } }, on === r.id ? (zh() ? '在上钩' : 'Hooked') : (zh() ? '上钩' : 'Hook it')));
    })));
    box.append(h('div', { class: 'row bait-acts' },
      h('button', { class: 'btn', onclick: () => { if (baitBucket.stir()) paint(); } }, zh() ? '换水' : 'Change water'),
      on ? h('button', { class: 'btn', onclick: () => { profile.liveBait = null; save(); paint(); } }, zh() ? '换回普通饵' : 'Ordinary bait again') : null));
  }
}

function shopTab(ui, box, paint) {
  const h = ui.h;
  box.append(h('p', { class: 'note' },
    zh() ? '活的，会动的。小鱼引小鱼，大饵引大鱼的道理这里也有：越贵的饵，越是大鱼在追。'
         : 'Live bait, by the bag. Bigger bait brings bigger fish: the dearer bags are the ones the hunters chase.'));
  box.append(h('div', { class: 'grid' }, Object.entries(BAITFISH).map(([id, b]) => {
    const s = SPECIES[id];
    const water = b.water === 'sea' ? (zh() ? '海' : 'sea') : b.water === 'both' ? (zh() ? '淡水 · 海' : 'fresh · sea') : (zh() ? '淡水' : 'fresh');
    const eats = designedEats(id).slice(0, 3).map(([fid]) => name(fid)).join('、');
    return h('div', { class: 'cell' },
      h('div', { class: 't' }, name(id), h('span', { class: 'water' }, water)),
      h('div', { class: 's' }, `${b.pack} ${zh() ? '条一袋' : 'to a bag'}${s ? ` · ${s.len[0]}–${s.len[1]} cm` : ''}`, h('br'), zh() ? `引：${eats}` : `Brings: ${eats}`),
      h('div', { class: 'row' },
        h('span', { class: 'price' }, fmt(b.price)),
        h('button', { class: 'btn seal', onclick: () => {
          if (profile.coins < b.price) { ui.toast(zh() ? '金币不够。' : 'Not enough coins.'); return; }
          profile.coins -= b.price;
          baitBucket.add(id, b.pack);
          ui.refresh && ui.refresh(); paint();
        } }, zh() ? '买一袋' : 'Buy')));
  })));
}

/* 海鲜摊: by the piece, for the kitchen and the log. Scallops only come from here. */
function marketTab(ui, box, paint) {
  const h = ui.h;
  box.append(h('p', { class: 'note' },
    zh() ? '海鲜摊上的东西按份卖。扇贝养在笼子里，只能买，钓不上来；虾和蟹买来可以当活饵。买来的记进图鉴，按最小的一条算，卖不出价钱。'
         : 'Sold by the portion. Scallops are grown in lantern nets and cannot be caught; prawns and crabs bought here can go on the hook. A purchase is logged as the smallest of its kind and sells for little.'));
  box.append(h('div', { class: 'grid' }, MARKET.map((m) => {
    const sp = SPECIES[m.id];
    return h('div', { class: 'cell' },
      h('div', { class: 't' }, zh() ? sp.zh : sp.en),
      h('div', { class: 's' }, (zh() ? m.zh : m.en) + (m.asBait ? (zh() ? ' · 可当活饵' : ' · can be bait') : '')),
      h('div', { class: 'row' },
        h('span', { class: 'price' }, fmt(m.price)),
        h('button', { class: 'btn seal', onclick: () => {
          if (profile.coins < m.price) { ui.toast(zh() ? '金币不够。' : 'Not enough coins.'); return; }
          profile.coins -= m.price;
          if (m.asBait) baitBucket.add(m.id, m.n);
          for (let i = 0; i < Math.min(m.n, 3); i++) recordMarket(m.id);
          ui.toast(zh() ? '买下了。' : 'Bought.');
          paint(); ui.refresh && ui.refresh();
        } }, zh() ? '买' : 'Buy')));
  })));
}

function chartTab(ui, box) {
  const h = ui.h;
  box.append(h('p', { class: 'note' },
    zh() ? '每种饵引什么鱼。亮着的，是你自己用这种饵钓上来的；灰的，是还在传说的。图鉴里能从鱼那边反着查。'
         : 'What each bait brings. Lit means you have landed that fish on it; grey is still hearsay. The fish log looks it up from the other side.'));
  box.append(h('div', { class: 'bait-rows chart' }, Object.entries(BAITFISH).map(([id, b]) => {
    const known = knownEats(id);
    return h('div', { class: 'bait-row' },
      h('div', { class: 'nm' }, h('b', {}, name(id)), h('span', { class: 'lat' }, `${b.price} · ${b.water}`)),
      h('div', { class: 'eats wide' }, designedEats(id).map(([fid, w]) => {
        const got = known.includes(fid);
        return h('span', { class: `bite ${got ? '' : 'unk'}`, style: { '--w': String(clamp(w / 2.6, 0.1, 1)) } }, got ? name(fid) : '？');
      })));
  })));
}

/* the rod shop: every method's actions, owned ones in hand or in the bag, lost ones gone */
export function openRodShop(ui) {
  if (ui && typeof ui.armory === 'function') return ui.armory('shop', 'rods');
  closeOthers();
  const h = ui.h;
  ui.modal((p) => {
    const body = h('div', { class: 'rod-shop' });
    p.append(h('h2', {}, zh() ? '竿 · 一根一调性' : 'Rods · one action each'), body);
    body.append(h('p', { class: 'note' },
      zh() ? '竿只有一种调性，长度随手上的竿。被鱼拖进水里、或者崩断了，这根竿就没了，得重新买；兜里有同钓法的备用竿会先顶上。线配得比竿硬，断的就是竿。'
           : 'A rod is one action; its lengths come with it. Dragged off the rest or snapped, it is gone and has to be bought again; a spare of the same method comes out of the bag first. A line matched heavier than the rod takes the rod, not the line.'));
    const paint = () => {
      body.querySelectorAll('.rod-sec').forEach((n) => n.remove());
      for (const [mode, list] of Object.entries(ROD_POWERS)) {
        const mid = list[Math.floor(list.length / 2)].k;
        body.append(h('div', { class: 'rod-sec' },
          h('div', { class: 'sec' }, MODES[mode] ? (zh() ? MODES[mode].zh : MODES[mode].en) : mode),
          h('div', { class: 'grid' }, list.map((rw) => {
            const owned = !!profile.rods[`${mode}:${rw.id}`];
            const inHand = (profile.gear[mode] && profile.gear[mode].power) === rw.id || (!profile.gear[mode] || !profile.gear[mode].power) && rodPowerNear(mode, null).id === rw.id;
            return h('div', { class: `cell ${inHand ? 'on' : ''}` },
              h('div', { class: 't' }, zh() ? rw.zh : rw.en),
              h('div', { class: 's' }, zh() ? `额定 ≈ ${rodRatingFor(mode, rw.id).toFixed(1)} kg 拉力` : `Rated ≈ ${rodRatingFor(mode, rw.id).toFixed(1)} kgf`),
              h('div', { class: 'row' },
                h('span', { class: 'price' }, owned ? (zh() ? '已有' : 'Owned') : fmt(rw.price)),
                h('button', { class: 'btn', disabled: inHand, onclick: () => {
                  if (!owned) {
                    if (!buyRod(mode, rw.id)) { ui.toast(zh() ? '金币不够。' : 'Not enough coins.'); return; }
                  } else setGear(mode, { power: rw.id });
                  paint();
                } }, inHand ? (zh() ? '在用' : 'In hand') : owned ? (zh() ? '装上' : 'Fit') : (zh() ? '买下' : 'Buy'))));
          }))));
      }
    };
    paint();
  }, { wide: true });
}

/* ---------- wiring ----------
   installBait(game, ui) once at boot (the meta module calls it): it learns what each landed fish
   was caught on, empties a sabiki string into the bucket, and shows a lost rod going — a pole
   pulled off its rest slides over the bank and under, a snapped rod cracks and its tip drops.
   updateBait(dt) runs every frame for that animation. */
let G = null, U = null;
const gone = [];   // rods on their way into the water: { g, t, dir, tip0, splashed }
const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3();

export function installBait(game, ui) {
  G = game; U = ui;
  bus.on('landed', (c) => {
    if (!c || c.kind !== 'fish') return;
    const via = c.via || viaNow();
    if (via && BAITFISH[via]) learn(c.id, via);
    // a sabiki rarely comes up with one: the rest go straight in the bucket
    if (c.extra > 0 && baitBucket.asBait(c)) {
      baitBucket.add(c.id, c.extra);
      bus.emit('toast', zh() ? `串钩上还有 ${c.extra} 条${name(c.id)}，进了饵桶。` : `${c.extra} more ${name(c.id)} on the sabiki; into the bucket.`);
    }
  });
  bus.on('rod-lost', ({ mode, why, rod, spare }) => {
    const m = G.mode;
    const zhv = zh();
    if (m && m.rod) {
      if (why === 'drag') sendRodOff(m.rod);
      else snapRod(m.rod);
      // the one in hand is gone at once; a spare comes out when the moment is over
      m.rod.group.visible = false; m.rod.group.userData.keepHidden = true;
    }
    bus.emit('toast', spare
      ? (zhv ? `从包里拿出备用的 ${spare.zh} 竿。` : `Out of the bag comes the spare ${spare.en} rod.`)
      : (zhv ? `这个钓法手里没有竿了。` : `No rod left for this method.`));
    // with a spare the method is rebuilt round it once the current moment is over
    if (spare) G.rebuildRod = mode;
  });
  bus.on('rod-bought', ({ mode }) => { if (G.modeId === mode) G.rebuildRod = mode; });
  bus.on('bait-out', () => { if (G.modeId === 'tai') G.rebuildRod = 'tai'; bus.emit('toast', zh() ? '饵鱼用完了，换回原来的饵。' : 'Out of bait fish; back to the usual bait.'); });
}
/* what the rig in hand is fishing with, for a catch whose roll did not record it */
function viaNow() {
  const m = G && G.mode;
  if (!m) return null;
  if (G.modeId === 'sea' && m.rig === 'live' && m.bait && m.bait.c) return m.bait.c.id;
  return null;
}

/* the pole goes: a copy of it is dragged out over the rest, tips down and sinks */
function sendRodOff(rod) {
  const g = rod.group.clone(true);
  G.scene.add(g);
  // the copy starts where the pole was, with the same world pose it was drawn in
  g.position.copy(rod.group.position);
  g.quaternion.copy(rod.group.quaternion);
  const dir = rod.axis.clone().setY(0);
  if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
  gone.push({ g, t: 0, dir: dir.normalize(), len: rod.length || 4, splashed: false, kind: 'drag', p0: g.position.clone(), q0: g.quaternion.clone() });
  // the rest knocked over, the butt scraping out and the pole going under: one recorded sound
  if (sfx.rodDragged) sfx.rodDragged(); else sfx.splash(0.6);
}
/* a snapped rod: the crack, and the broken tip section dropping off the line */
function snapRod(rod) {
  const tip = rod.tipPos.clone();
  if (sfx.rodSnap) sfx.rodSnap(); else sfx.snap();
  if (G.fx) G.fx.splash(tip.x, tip.z, 0.35);
}
export function updateBait(dt) {
  if (!G) return;
  for (let i = gone.length - 1; i >= 0; i--) {
    const r = gone[i];
    r.t += dt;
    const T = 2.6;
    // the fish takes off with it: first it is dragged over the rest (flat, butt first), then the
    // tip dips, then the whole pole goes under the surface and out of sight
    const d = Math.min(1, r.t / T);
    r.g.position.copy(r.p0).addScaledVector(r.dir, r.len * 0.55 * Math.sqrt(d));
    r.g.position.y = r.p0.y - 0.55 * Math.pow(d, 3);
    SIDE.crossVectors(r.dir, UP).normalize();
    r.g.quaternion.copy(r.q0);
    // about the axis across the direction of travel: the tip drops as the slide goes on
    r.g.rotateOnWorldAxis(SIDE, -1.05 * Math.pow(d, 2));
    if (!r.splashed && d > 0.18 && G.fx) {
      r.splashed = true;
      const p = r.g.position;
      G.fx.splash(p.x + r.dir.x * r.len * 0.5, p.z + r.dir.z * r.len * 0.5, 0.9);
    }
    if (r.t > T) { G.scene.remove(r.g); gone.splice(i, 1); }
  }
  // rebuild the method round a new rod once nothing is in the water
  if (G.rebuildRod && G.mode && G.state === 'play' && ['ready'].includes(G.mode.state) && !gone.length) {
    const mode = G.rebuildRod; G.rebuildRod = null;
    if (G.modeId === mode) G.setMode(mode);
  }
}

export { selfHook, selfHookChance };
