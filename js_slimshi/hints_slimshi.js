/* The hint line, as steps a player can scan: each step is a key (or a touch gesture) and a few
   words. The long sentences in the text tables stay as the fallback and as the tutorial's
   source; here every line is cut to what the hand has to do now.
   A step is [keys, words]; keys is a string of tokens split by spaces:
   LMB RMB Wheel Mouse Space F Q E C B V T R H P, or 'hold:LMB' for "hold the left button". */

export const URGENT = new Set(['lureBite', 'land', 'iceLand', 'strikeNow', 'iceFlag', 'lureSnag', 'lureNested', 'liveTake', 'topStrike', 'seaDive', 'seaBottom', 'swung']);

export const HINTS = {
  zh: {
    taiReady: [['hold:LMB', '按住抬竿'], ['LMB', '松开抛出'], ['Mouse', '左右调方向']],
    taiWait: [['', '盯漂：小点别动'], ['LMB', '顿口 · 黑漂 · 送漂时提竿']],
    taiFight: [['hold:LMB', '扬竿'], ['Wheel', '力度'], ['Mouse', '往鱼的反方向压']],
    lureReady: [['Mouse', '指向落点'], ['hold:LMB', '蓄力'], ['LMB', '松开抛投']],
    lureRetrieve: [['hold:LMB', '收线'], ['RMB', '抽竿'], ['hold:F', '开线下沉'], ['Wheel', '收线速度'], ['C', '水下镜头']],
    lureLetOut: [['', '开着线，饵在下沉'], ['LMB', '摇轮合线']],
    lureBite: [['Space', '刺鱼！']],
    lureSnag: [['hold:LMB', '慢慢拉'], ['RMB', '抖竿'], ['hold:F', '松线退出'], ['', '拉太狠会断']],
    lureNested: [['LMB', '解线：答对一张解开一股']],
    fight: [['hold:LMB', '收线'], ['Q E', '泄力'], ['Wheel', '速度'], ['Mouse', '反方向压']],
    seaReady: [['LMB', '开离合放铁板'], ['', '到鱼层再点一次'], ['B', '换钓组']],
    seaDrop: [['', '铁板在下沉'], ['LMB', '到鱼层合线']],
    seaBottom: [['LMB', '触底！马上合线抽起来']],
    seaJig: [['hold:LMB', '收线'], ['RMB', '有节奏地抽'], ['hold:F', '再沉一点'], ['Wheel', '速度']],
    liveReady: [['LMB', '开离合放活饵'], ['B', '钓组'], ['V', '换饵鱼']],
    liveDrop: [['', '活饵在下沉'], ['LMB', '到水层合线']],
    liveSoak: [['hold:LMB', '收线'], ['hold:F', '放线'], ['', '看声呐：大鱼会朝饵升上来']],
    liveNervous: [['', '饵鱼慌了，有大鱼靠近 · 别动']],
    liveTake: [['', '吃饵了！数一两秒'], ['Space', '刺鱼']],
    topReady: [['Mouse', '瞄准鸟群和炸水'], ['hold:LMB', '蓄力'], ['LMB', '松开抛投'], ['V', '换饵'], ['B', '钓组']],
    topRetrieve: [['hold:LMB', '收线'], ['RMB', '抽一下'], ['', '炸水区最容易炸']],
    topStrike: [['', '炸水了！等竿上有分量'], ['Space', '刺鱼']],
    seaDive: [['Mouse', '鱼钻船底！反方向压竿']],
    raid: [['LMB', '点一条鱼下网'], ['', '偷两条主人就回来']],
    land: [['Space', '起鱼']],
    swung: [['', '线组扛得住，直接飞鱼上岸']],
    strikeNow: [['LMB', '提竿！']],
    flyReady: [['hold:LMB', '后甩'], ['LMB', '线拉直时松手前送'], ['', '连甩几次放线']],
    flyDrift: [['', '飞蝇顺水漂'], ['RMB', '补线防拖漂'], ['LMB', '鱼吞飞蝇时扬竿']],
    flyPick: [['hold:LMB', '收起来再甩一次']],
    iceDrill: [['hold:LMB', '摇冰钻'], ['R', '换钓点']],
    iceReady: [['LMB', '开线下沉'], ['', '看左边的声呐']],
    iceDrop: [['', '钓组在下沉'], ['LMB', '到水层停住']],
    iceJig: [['LMB', '抖竿'], ['hold:LMB', '慢收'], ['hold:F', '放线'], ['RMB', '原地抖'], ['', '弹簧漂一点头就刺']],
    iceLand: [['Space', '把鱼从冰洞拎上来']],
    iceFlag: [['T', '旗子竖了！跑过去']],
    iceRun: [['', '跑过去……']],
    iceHand: [['hold:LMB', '一把一把往上拉'], ['', '鱼冲时松手']]
  },
  en: {
    taiReady: [['hold:LMB', 'raise the pole'], ['LMB', 'release to swing'], ['Mouse', 'aim']],
    taiWait: [['', 'Watch the float: a nibble, wait'], ['LMB', 'strike on a drop, sink or lift']],
    taiFight: [['hold:LMB', 'lift'], ['Wheel', 'force'], ['Mouse', 'push away from the fish']],
    lureReady: [['Mouse', 'aim'], ['hold:LMB', 'charge'], ['LMB', 'release to cast']],
    lureRetrieve: [['hold:LMB', 'reel'], ['RMB', 'twitch'], ['hold:F', 'let it sink'], ['Wheel', 'speed'], ['C', 'lure cam']],
    lureLetOut: [['', 'Bail open, the lure is sinking'], ['LMB', 'close the bail']],
    lureBite: [['Space', 'set the hook!']],
    lureSnag: [['hold:LMB', 'pull steadily'], ['RMB', 'pop the rod'], ['hold:F', 'give slack'], ['', 'too hard and it parts']],
    lureNested: [['LMB', 'unpick it: each right call clears a strand']],
    fight: [['hold:LMB', 'reel'], ['Q E', 'drag'], ['Wheel', 'speed'], ['Mouse', 'push away']],
    seaReady: [['LMB', 'drop the jig'], ['', 'click again at the fish'], ['B', 'rig']],
    seaDrop: [['', 'The jig is sinking'], ['LMB', 'engage at the fish']],
    seaBottom: [['LMB', 'Bottom! Engage and work it']],
    seaJig: [['hold:LMB', 'reel'], ['RMB', 'jig in rhythm'], ['hold:F', 'sink deeper'], ['Wheel', 'speed']],
    liveReady: [['LMB', 'send the bait down'], ['B', 'rig'], ['V', 'next bait']],
    liveDrop: [['', 'The bait is going down'], ['LMB', 'engage at depth']],
    liveSoak: [['hold:LMB', 'reel up'], ['hold:F', 'let out'], ['', 'on the sonar a big mark rises to the bait']],
    liveNervous: [['', 'The bait is panicking. Something big is close. Wait']],
    liveTake: [['', 'It took it! Count two'], ['Space', 'set']],
    topReady: [['Mouse', 'aim at the birds'], ['hold:LMB', 'charge'], ['LMB', 'cast'], ['V', 'lure'], ['B', 'rig']],
    topRetrieve: [['hold:LMB', 'reel'], ['RMB', 'work it'], ['', 'strikes come in the boil']],
    topStrike: [['', 'Blow-up! Wait for the weight'], ['Space', 'set']],
    seaDive: [['Mouse', 'It is diving under the boat. Push the other way']],
    raid: [['LMB', 'click a fish to net it'], ['', 'two steals and the owner is back']],
    land: [['Space', 'land it']],
    swung: [['', 'The tackle can take it: swung straight in']],
    strikeNow: [['LMB', 'strike!']],
    flyReady: [['hold:LMB', 'back cast'], ['LMB', 'release as it straightens'], ['', 'false-cast for distance']],
    flyDrift: [['', 'The fly drifts'], ['RMB', 'mend before it drags'], ['LMB', 'lift when it is taken']],
    flyPick: [['hold:LMB', 'pick up and cast again']],
    iceDrill: [['hold:LMB', 'crank the auger'], ['R', 'move']],
    iceReady: [['LMB', 'let the jig sink'], ['', 'watch the flasher on the left']],
    iceDrop: [['', 'The jig is sinking'], ['LMB', 'stop it at depth']],
    iceJig: [['LMB', 'lift the jig'], ['hold:LMB', 'reel slowly'], ['hold:F', 'let out'], ['RMB', 'shimmy'], ['', 'set when the spring nods']],
    iceLand: [['Space', 'lift it out through the hole']],
    iceFlag: [['T', 'Flag up! Run']],
    iceRun: [['', 'Running over...']],
    iceHand: [['hold:LMB', 'pull hand over hand'], ['', 'let go when it runs']]
  }
};

/* What a key token says on a key cap, and what it means on a touch screen. */
const CAP = {
  zh: { LMB: '左键', RMB: '右键', Wheel: '滚轮', Mouse: '鼠标', Space: '空格' },
  en: { LMB: 'Click', RMB: 'R-click', Wheel: 'Wheel', Mouse: 'Mouse', Space: 'Space' }
};
const TOUCH = {
  zh: { LMB: '点屏幕', 'hold:LMB': '按住屏幕', RMB: '抽竿键', Wheel: '速度', Mouse: '拖动', Space: '大按钮', 'hold:F': '按住放线', F: '放线键' },
  en: { LMB: 'Tap', 'hold:LMB': 'Hold', RMB: 'Twitch', Wheel: 'Speed', Mouse: 'Drag', Space: 'Big button', 'hold:F': 'Hold let-out', F: 'Let-out' }
};

/* A row of key caps for one step, as DOM. Mouse buttons get a small mouse glyph with the
   pressed side filled, so "left" and "right" read without words. */
export function keyCaps(h, keys, lang, touch = false) {
  if (!keys) return null;
  const out = [];
  for (const raw of keys.split(' ')) {
    const hold = raw.startsWith('hold:');
    const k = hold ? raw.slice(5) : raw;
    if (touch && (TOUCH[lang][raw] || TOUCH[lang][k])) {
      out.push(h('kbd', { class: 'cap touch' }, TOUCH[lang][raw] || TOUCH[lang][k]));
      continue;
    }
    if (k === 'LMB' || k === 'RMB') {
      const left = k === 'LMB';
      out.push(h('kbd', { class: `cap mouse${hold ? ' hold' : ''}`, title: CAP[lang][k], html:
        `<svg viewBox="0 0 16 22" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="19" rx="6.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M8 1.5v7" stroke="currentColor" stroke-width="1.2"/><path d="${left ? 'M8 1.8 A6.2 6.2 0 0 0 1.8 8 V8.5 H8 Z' : 'M8 1.8 A6.2 6.2 0 0 1 14.2 8 V8.5 H8 Z'}" fill="currentColor"/></svg>` +
        `<span>${hold ? (lang === 'zh' ? '按住' : 'hold') : (lang === 'zh' ? (left ? '左键' : '右键') : (left ? 'click' : 'R-click'))}</span>` }));
    } else {
      out.push(h('kbd', { class: `cap${hold ? ' hold' : ''}${k.length > 2 ? ' wide' : ''}` }, (hold ? (lang === 'zh' ? '按住 ' : 'hold ') : '') + (CAP[lang][k] || k)));
    }
  }
  return out;
}

/* Steps for a hint key: the structured line if there is one, else the long sentence. */
export function hintSteps(key, lang, fallback) {
  const s = (HINTS[lang] || HINTS.en)[key];
  if (s) return s;
  return fallback ? [['', fallback]] : null;
}
