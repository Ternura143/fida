/* The hint line, as steps a player can scan: each step is a key (or a touch gesture) and a few
   crisp words grounded in real angling technique. The fuller explanation sentences in TEXT.hints
   appear underneath the first few times a state is seen (and whenever re-enabled in Settings);
   here every chip tells the hand what to do right now and why.
   A step is [keys, words]; keys is a string of tokens split by spaces:
   LMB RMB Wheel Mouse Space F Q E C B V T R H P, or 'hold:LMB' for "hold the left button". */

export const URGENT = new Set(['lureBite', 'land', 'iceLand', 'strikeNow', 'iceFlag', 'lureSnag', 'lureNested', 'liveTake', 'topStrike', 'seaDive', 'seaBottom', 'swung']);

export const HINTS = {
  zh: {
    taiReady: [['hold:LMB', '抬竿蓄势'], ['LMB', '松手荡入窝点'], ['Mouse', '左右瞄准']],
    taiWait: [['', '碎点是蹭线闹窝别提'], ['LMB', '顿口 · 黑漂 · 顶漂再提竿']],
    taiFight: [['hold:LMB', '立竿弓鱼'], ['', '红区松手送竿'], ['Wheel', '力度'], ['Mouse', '反方向八字溜鱼']],
    lureReady: [['Mouse', '瞄准草边礁石伏击位'], ['hold:LMB', '压竿蓄力'], ['LMB', '松开远投']],
    lureRetrieve: [['hold:LMB', '收线'], ['RMB', '抽停诱鱼'], ['hold:F', '自由飘落跳底'], ['Wheel', '收速控层'], ['C', '水下镜']],
    lureLetOut: [['', '线杯已开 · 饵自由飘落易截口'], ['LMB', '摇轮合线']],
    lureBite: [['Space', '顿口吃重 · 刺鱼！']],
    lureSnag: [['hold:LMB', '轻绷'], ['RMB', '弹抖竿尖'], ['hold:F', '松线冲脱'], ['', '死拉必断线']],
    lureNested: [['LMB', '拆炸线：每答对一卡解开一股']],
    fight: [['hold:LMB', '收线'], ['Q E', '调泄力'], ['', '红区松手出线'], ['Mouse', '反方向压竿']],
    seaReady: [['LMB', '开离合放铁板'], ['', '看声呐弧线合线'], ['B', '切铁板/活饵/波爬']],
    seaDrop: [['', '铁板自由下潜 · 盯探鱼器鱼层'], ['LMB', '合线']],
    seaBottom: [['LMB', '触底线松！立刻合线抽离防挂礁']],
    seaJig: [['hold:LMB', '收线'], ['RMB', '节奏快抽飘落'], ['hold:F', '开离合补沉'], ['Wheel', '收速']],
    liveReady: [['LMB', '开离合送活饵下水'], ['B', '换钓组'], ['V', '换饵鱼']],
    liveDrop: [['', '铅坠带活饵下潜'], ['LMB', '到目标层合线']],
    liveSoak: [['hold:LMB', '收浅'], ['hold:F', '放深'], ['', '盯声呐：巨物粗回波正朝活饵逼近']],
    liveNervous: [['', '饵鱼惊逃敲竿尖 · 大鱼就在眼前别动！']],
    liveTake: [['', '走线了！默数两秒让圆钩滑入嘴角'], ['Space', '合线坐钩']],
    topReady: [['Mouse', '瞄准海鸟俯冲炸水饵球'], ['hold:LMB', '蓄力'], ['LMB', '远投'], ['V', '切波爬/铅笔'], ['B', '换钓组']],
    topRetrieve: [['hold:LMB', '收线'], ['RMB', '抽撞水花/走狗'], ['', '穿过炸水白沫最易爆口']],
    topStrike: [['', '炸水破浪！稳住等竿尖吃重'], ['Space', '重刺']],
    seaDive: [['Mouse', '巨物死扎船底！反方向压竿防磨断主线']],
    raid: [['LMB', '点准一条鱼下抄网'], ['', '偷两条塘主就赶来']],
    land: [['Space', '鱼已翻白 · 抄网起鱼']],
    swung: [['', '线竿余量充足 · 直接飞鱼上岸']],
    strikeNow: [['LMB', '干脆口 · 提竿！']],
    flyReady: [['hold:LMB', '后挥展线'], ['LMB', '身后拉直瞬间前送'], ['', '空挥放长 · 停手轻落']],
    flyDrift: [['', '顺流无拖曳自然漂'], ['RMB', '往上游翻线防拖漂'], ['LMB', '起水吸蝇即扬竿']],
    flyPick: [['hold:LMB', '漂完鱼区 · 挑起重新抛投']],
    iceDrill: [['hold:LMB', '摇钻破冰'], ['R', '换浅滩/陡坡/深坑']],
    iceReady: [['LMB', '开轮放饵入洞'], ['', '看左侧圆盘闪光探鱼器']],
    iceDrop: [['', '橙线为饵 · 黄红为鱼'], ['LMB', '到鱼层停住或直落水底']],
    iceJig: [['LMB', '轻挑飘落再停顿'], ['RMB', '微颤诱口'], ['hold:F', '放深'], ['', '回波重合 · 弹簧点头即刺']],
    iceLand: [['Space', '顺冰洞拎鱼上冰']],
    iceFlag: [['T', '活饵冰旗弹起！跑过去']],
    iceRun: [['', '踏雪跑向竖旗洞口……']],
    iceHand: [['hold:LMB', '一把把捯线'], ['', '大鱼猛冲立刻松手放线']]
  },
  en: {
    taiReady: [['hold:LMB', 'raise pole'], ['LMB', 'release into swim'], ['Mouse', 'aim']],
    taiWait: [['', 'Ignore tiny nibbles & rubs'], ['LMB', 'strike on crisp drop, sink or lift']],
    taiFight: [['hold:LMB', 'lift to bow'], ['', 'release in red'], ['Wheel', 'force'], ['Mouse', 'steer opposite']],
    lureReady: [['Mouse', 'aim at cover'], ['hold:LMB', 'load rod'], ['LMB', 'release to cast']],
    lureRetrieve: [['hold:LMB', 'reel'], ['RMB', 'twitch-pause'], ['hold:F', 'free-fall hop'], ['Wheel', 'speed/depth'], ['C', 'lure cam']],
    lureLetOut: [['', 'Bail open · fluttering down draws strikes'], ['LMB', 'close bail']],
    lureBite: [['Space', 'Heavy knock · set the hook!']],
    lureSnag: [['hold:LMB', 'steady pull'], ['RMB', 'pop rod tip'], ['hold:F', 'slack free'], ['', 'yanking snaps line']],
    lureNested: [['LMB', 'unpick backlash: each right call clears a strand']],
    fight: [['hold:LMB', 'reel'], ['Q E', 'drag'], ['', 'ease off in red'], ['Mouse', 'lean against run']],
    seaReady: [['LMB', 'open clutch & drop jig'], ['', 'engage at sonar arches'], ['B', 'jig / live / topwater']],
    seaDrop: [['', 'Jig falling free · watch sonar layer'], ['LMB', 'engage']],
    seaBottom: [['LMB', 'Bottom slack! Engage & lift clear of reef']],
    seaJig: [['hold:LMB', 'reel'], ['RMB', 'pitch & flutter'], ['hold:F', 'drop deeper'], ['Wheel', 'speed']],
    liveReady: [['LMB', 'send live bait down'], ['B', 'rig'], ['V', 'next bait']],
    liveDrop: [['', 'Sinker taking live bait down'], ['LMB', 'engage at layer']],
    liveSoak: [['hold:LMB', 'reel up'], ['hold:F', 'let out'], ['', 'watch sonar: big mark rising to bait']],
    liveNervous: [['', 'Bait panicking & tip knocking · predator close, wait!']],
    liveTake: [['', 'Line running! Count two for circle hook'], ['Space', 'engage & set']],
    topReady: [['Mouse', 'aim at diving birds & baitball'], ['hold:LMB', 'load'], ['LMB', 'cast'], ['V', 'popper/pencil'], ['B', 'rig']],
    topRetrieve: [['hold:LMB', 'reel'], ['RMB', 'chug / walk-the-dog'], ['', 'work through white boil']],
    topStrike: [['', 'Surface blow-up! Wait for weight on rod'], ['Space', 'set hard']],
    seaDive: [['Mouse', 'Diving under hull! Lean opposite to stop chafe']],
    raid: [['LMB', 'click a fish to scoop'], ['', 'two steals brings the owner']],
    land: [['Space', 'spent on its side · land it']],
    swung: [['', 'Tackle out-muscles it: swung straight ashore']],
    strikeNow: [['LMB', 'clean take · strike!']],
    flyReady: [['hold:LMB', 'backcast'], ['LMB', 'release as loop straightens'], ['', 'false-cast, stop to land']],
    flyDrift: [['', 'Drag-free natural drift'], ['RMB', 'mend upstream'], ['LMB', 'lift on the sip']],
    flyPick: [['hold:LMB', 'drift finished · pick up & recast']],
    iceDrill: [['hold:LMB', 'crank auger'], ['R', 'flat / drop-off / basin']],
    iceReady: [['LMB', 'drop jig down hole'], ['', 'watch circular flasher']],
    iceDrop: [['', 'Orange = jig · Red = fish'], ['LMB', 'stop at mark or hit bottom']],
    iceJig: [['LMB', 'lift, flutter & pause'], ['RMB', 'shimmy'], ['hold:F', 'deeper'], ['', 'marks merge & spring nods: strike']],
    iceLand: [['Space', 'lift up through the ice']],
    iceFlag: [['T', 'Tip-up flag sprung! Run over']],
    iceRun: [['', 'Running across the ice...']],
    iceHand: [['hold:LMB', 'pull hand over hand'], ['', 'release when it surges']]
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
