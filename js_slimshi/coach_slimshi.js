/* First-time tutorials, one per method. Each step names the action, shows the keys, rings the
   real control or readout it is about, and moves on when the player has actually done it —
   not when they click "next". Passive steps (just look at this) move on by themselves after a
   few seconds and also have a "next" button. Every tutorial can be skipped, and replayed from
   Settings.

   A step: { zh, en, keys, target, done(ctx) -> bool, auto (seconds, for passive steps),
             enter(ctx) (once, when the step starts), lost (states that send it back to step 0) }
   target: a CSS selector of a HUD element, or 'pip' for the picture-in-picture circle. */

import { keyCaps } from './hints_slimshi.js';

const inFight = (c) => c.st === 'fight';
const spent = (c) => !!(c.m.fight && (c.m.fight.canLand || c.m.fight.stamina < 0.4));
const landed = (c) => ['landing', 'reveal', 'netting', 'tipland'].includes(c.st) || c.g.state === 'reveal';
// a first-timer gets a fish soon: the wait for a bite is capped while the step asks for one
const soon = (sec) => (c) => { if (c.m && c.m.nextBiteIn > sec) c.m.nextBiteIn = sec; if (c.m && c.m.nextFollow > sec) c.m.nextFollow = sec; };

const FIGHT = {
  zh: '中鱼了！按住收线，看左下的拉力表：指针进红区就松手，让鱼拉走线。鼠标往鱼跑的反方向压，它累得更快。',
  en: 'Fish on! Hold to reel and watch the tension dial at the bottom left: in the red, let go and let it take line. Push the mouse against its run to tire it faster.'
};
const LAND = {
  zh: '它没劲了，靠到脚下了：按空格起鱼。轻的直接飞鱼上岸，重的用抄网。',
  en: 'It is spent and close: press Space to land it. A light fish is swung in, a heavy one goes in the net.'
};

export const COACH = {
  tai: [
    { zh: '台钓先抛竿：按住左键把竿抬起来，松手把钓组甩出去。', en: 'Float fishing starts with a cast: hold the left button to raise the pole, release to swing the rig out.', keys: 'hold:LMB LMB', done: (c) => ['settling', 'waiting'].includes(c.st) },
    { zh: '右边的圆窗是漂相。漂立稳以后，数一数水面上露出几目。', en: 'The circle on the right is the float, close up. Once it settles, count how many segments show above the water.', target: 'pip', auto: 6, done: (c) => c.t > 6 },
    { zh: '小点一下是“点”，别动。往下一顿、整个沉下去（黑漂）、或往上送：马上点左键提竿。', en: 'A little bob is a nibble: wait. A sharp drop, a full sink or a lift: click at once to strike.', keys: 'LMB', target: 'pip', enter: soon(6), done: inFight },
    { ...FIGHT, keys: 'hold:LMB Mouse', target: '#fight', done: spent, lost: ['ready'] },
    { ...LAND, keys: 'Space', target: '#fishbar', done: landed, lost: ['ready'] }
  ],
  lure: [
    { zh: '路亚：鼠标指向想抛的地方，按住左键蓄力，松开抛出。', en: 'Lure: point where you want to cast, hold the left button to load the rod, release to cast.', keys: 'Mouse hold:LMB', done: (c) => ['retrieve', 'snag', 'nested'].includes(c.st) },
    { zh: '按住左键收线，松开停一停；右键抽一下竿，饵会像受伤的小鱼一样窜。', en: 'Hold to reel, let go to pause; right click to twitch and the lure darts like a hurt baitfish.', keys: 'hold:LMB RMB', target: '#reelbox', done: (c) => c.reel > 1.2 && (c.twitch || c.t > 7) },
    { zh: '滚轮调收线速度（下面的圆点）。慢收贴底，快收走上层。', en: 'The wheel sets reel speed (the dots). Slow keeps it deep, fast keeps it high.', keys: 'Wheel', target: '#reelbox', auto: 7, done: (c) => c.gearChanged || c.t > 7 },
    { zh: '竿梢一顿、线一跳就是咬口：马上按空格刺鱼。', en: 'A knock on the tip, a jump in the line: that is a bite. Press Space at once.', keys: 'Space', target: '#strike', enter: soon(5), done: inFight },
    { ...FIGHT, keys: 'hold:LMB Q E', target: '#fight', done: spent, lost: ['ready'] },
    { ...LAND, keys: 'Space', target: '#fishbar', done: landed, lost: ['ready'] }
  ],
  sea: [
    { zh: '海钓：点左键打开离合，铁板自由下沉。右上角是探鱼器：一道道弧线就是鱼。', en: 'Sea: click to throw the clutch and the jig drops free. Top right is the sounder: each arch is a fish.', keys: 'LMB', target: '#sonar', done: (c) => c.st !== 'ready' },
    { zh: '铁板沉到弧线那一层时再点一次左键合线。', en: 'When the jig reaches the depth of the arches, click again to engage.', keys: 'LMB', target: '#sonar', done: (c) => ['jig', 'soak', 'retrieve', 'bite', 'fight'].includes(c.st) },
    { zh: '按住左键收线，同时有节奏地点右键抽：铁板一跳一落最招鱼。', en: 'Hold to reel and tap right click in a rhythm: a jig that hops and flutters draws strikes.', keys: 'hold:LMB RMB', target: '#reelbox', enter: soon(6), done: (c) => c.t > 6 || ['bite', 'fight'].includes(c.st) },
    { zh: '竿头一沉就是咬了：按空格刺鱼。', en: 'The tip loads up: that is a bite. Press Space.', keys: 'Space', target: '#strike', enter: soon(4), done: inFight },
    { ...FIGHT, keys: 'hold:LMB Q E', target: '#fight', done: spent, lost: ['ready'] },
    { ...LAND, keys: 'Space', target: '#fishbar', done: landed, lost: ['ready'] }
  ],
  fly: [
    { zh: '飞蝇钓：按住左键，竿往后摆，线在身后展开。看下面的计时条。', en: 'Fly: hold the left button, the rod swings back and the line unrolls behind you. Watch the bar below.', keys: 'hold:LMB', target: '#flymeter', done: (c) => c.st !== 'ready' },
    { zh: '计时条走到金色区（线在身后拉直）时松手前送。停手就让飞蝇落水。', en: 'Release when the bar reaches the gold band (the line is straight behind you). Stop casting to let the fly land.', keys: 'LMB', target: '#flymeter', done: (c) => c.st === 'drift' },
    { zh: '盯着圆窗里的飞蝇。标签变成“快拖了”时点右键往上游补线。', en: 'Watch the fly in the circle. When the label says the drag is coming, right click to mend upstream.', keys: 'RMB', target: 'pip', auto: 9, done: (c) => c.mend || c.t > 9 },
    { zh: '水面一圈涟漪、飞蝇不见了：点左键扬竿。太早太晚都会吐钩。', en: 'A ring on the water and the fly is gone: click to lift. Too early or too late and it lets go.', keys: 'LMB', target: 'pip', enter: soon(5), done: inFight },
    { ...FIGHT, keys: 'hold:LMB Mouse', target: '#fight', done: spent, lost: ['ready'] },
    { ...LAND, keys: 'Space', target: '#fishbar', done: landed, lost: ['ready'] }
  ],
  ice: [
    { zh: '冰钓先打洞：按住左键摇冰钻，直到钻透冰层。', en: 'Ice starts with a hole: hold the left button to crank the auger until it breaks through.', keys: 'hold:LMB', done: (c) => !['drill', 'augerOut'].includes(c.st) },
    { zh: '点左键开线，钓组往下沉。左下的探鱼器上橙色那一下就是你的钓组；到想要的深度再点一下停住。', en: 'Click to let the jig sink. On the flasher at the bottom left the orange mark is your jig; click again to stop it at the depth you want.', keys: 'LMB', target: '#flasher', done: (c) => c.st === 'jig' },
    { zh: '点一下抖竿，钓组跳起来再飘下去，然后停住等。探鱼器上的鱼影会往钓组靠。', en: 'Click to lift the jig and let it flutter down, then wait. Marks on the flasher rise toward it.', keys: 'LMB', target: '#flasher', enter: soon(6), done: (c) => c.t > 6 || ['bite', 'fight'].includes(c.st) },
    { zh: '竿头的弹簧一点头：点左键刺鱼。', en: 'When the spring tip nods: click to set the hook.', keys: 'LMB', target: '#flasher', enter: soon(4), done: inFight },
    { ...FIGHT, keys: 'hold:LMB', target: '#fight', done: spent, lost: ['ready', 'jig'] },
    { zh: '鱼到洞口了：按空格把它从冰洞里拎上来。', en: 'It is under the hole: press Space to lift it out.', keys: 'Space', target: '#fishbar', done: landed, lost: ['ready', 'jig'] }
  ],
  raid: [
    { zh: '这是别人家的鱼塘。看准一条鱼，点它下网。', en: "Someone else's pond. Pick a fish and click it to net it.", keys: 'LMB', auto: 8, done: (c) => c.t > 8 },
    { zh: '偷两条主人就回来了。雷管能炸，但炸死的鱼没法卖。', en: 'Two steals and the owner is back. Dynamite works, but blasted fish cannot be sold.', auto: 8, done: (c) => c.t > 8 }
  ]
};
const TITLE = { tai: ['台钓入门', 'Float fishing'], lure: ['路亚入门', 'Lure fishing'], sea: ['海钓入门', 'Sea jigging'], fly: ['飞蝇入门', 'Fly fishing'], ice: ['冰钓入门', 'Ice fishing'], raid: ['偷鱼', 'The raid'] };

export function createCoach(h, { game, profile, persist, lang, touch, bus, onChange }) {
  const card = h('div', { id: 'tutor', class: 'paper hidden', role: 'dialog' });
  const ring = h('div', { id: 'coachring', class: 'hidden' });
  const zh = () => lang() !== 'en';
  let mode = null, i = 0, t = 0, okT = 0, entered = false;
  const ctx = { reel: 0, twitch: false, gearChanged: false, mend: false };
  bus.on('gear', () => { ctx.gearChanged = true; });
  bus.on('cast-grade', (k) => { if (k === 'mend') ctx.mend = true; });

  const C = { card, ring, active: false };
  const steps = () => COACH[mode] || [];
  function end(done) {
    if (mode && done) { profile.tutorial[mode] = true; persist(); }
    C.active = false; mode = null;
    card.classList.add('hidden'); ring.classList.add('hidden');
    onChange && onChange(false);
  }
  function paint() {
    const s = steps()[i];
    if (!s) return end(true);
    const Z = zh();
    card.innerHTML = '';
    card.append(
      h('div', { class: 'top' },
        h('b', {}, TITLE[mode][Z ? 0 : 1]),
        h('span', { class: 'dots' }, ...steps().map((_, k) => h('i', { class: k < i ? 'done' : k === i ? 'on' : '' })))),
      h('p', {}, Z ? s.zh : s.en),
      s.keys ? h('div', { class: 'keys' }, keyCaps(h, s.keys, Z ? 'zh' : 'en', touch())) : null,
      h('div', { class: 'row' },
        h('button', { class: 'btn ghost-ink small', onclick: () => end(true) }, Z ? '跳过教程' : 'Skip tutorial'),
        s.auto ? h('button', { class: 'btn small', onclick: () => next() }, Z ? '下一步' : 'Next') : h('span', { class: 'wait' }, Z ? '做到这一步就继续' : 'Do it to continue')));
  }
  function next() {
    i++; t = 0; okT = 0; entered = false;
    ctx.reel = 0; ctx.twitch = false; ctx.gearChanged = false; ctx.mend = false;
    card.classList.remove('ok');
    if (i >= steps().length) return end(true);
    paint();
  }
  /* start the tutorial for the method in hand, if it has not been seen (or if forced) */
  C.start = (m, force = false) => {
    if (!COACH[m] || (profile.tutorial[m] && !force)) { if (C.active) end(false); return; }
    mode = m; i = 0; t = 0; okT = 0; entered = false; C.active = true;
    card.classList.remove('hidden', 'ok');
    paint();
    onChange && onChange(true);
  };
  C.stop = () => { if (C.active) end(false); };
  // what the step is waiting for, for the probe and the dev panel
  C.state = () => ({ mode, i, t, ...ctx, st: game.mode && game.mode.state });
  C.repaint = () => { if (C.active) paint(); };

  C.update = (dt, W, H, boxOf) => {
    if (!C.active) return;
    const m = game.mode;
    if (!m || game.modeId !== mode) return end(false);
    const s = steps()[i];
    if (!s) return end(true);
    t += dt;
    if (game.input.down && ['retrieve', 'jig', 'soak'].includes(m.state)) ctx.reel += dt;
    if (game.input.rightPressed || game.injectTwitch) ctx.twitch = true;
    const c = { m, g: game, st: m.state, t, ...ctx };
    if (!entered) { entered = true; s.enter && s.enter(c); }
    if (s.lost && s.lost.includes(m.state) && i > 0) { i = 0; t = 0; entered = false; paint(); return; }
    // a short tick mark before moving on, so the player sees the step was taken
    if (okT > 0) { okT -= dt; if (okT <= 0) next(); }
    else if (s.done(c)) { okT = 0.7; card.classList.add('ok'); }
    // the ring round the thing the step is about
    const r = s.target ? boxOf(s.target) : null;
    if (r && r.w > 4) {
      const pad = s.target === 'pip' ? 6 : 8;
      ring.classList.remove('hidden');
      ring.classList.toggle('round', s.target === 'pip' || s.target === '#flasher');
      Object.assign(ring.style, { left: `${r.x - pad}px`, top: `${r.y - pad}px`, width: `${r.w + pad * 2}px`, height: `${r.h + pad * 2}px` });
    } else ring.classList.add('hidden');
  };
  return C;
}
