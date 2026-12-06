/* Words for the sea rigs, added to the shared text tables at load so the HUD's hint line,
   toasts, signals and results can show them without the tables having to know about them. */

import { TEXT } from './content_slimshi.js';

const ADD = {
  zh: {
    hints: {
      seaReady: '点左键拨开离合放铁板 · 看声呐，到鱼层再点一次合线 · B 换钓组',
      seaDrop: '离合已开，铁板自由下沉，拇指压着线杯 · 到鱼层点左键合线',
      seaBottom: '触底了！线松了——点左键合线，马上抽起来',
      seaJig: '按住左键收线 · 有节奏地点右键抽铁板 · 按住 F 开离合让铁板再沉 · 滚轮调收线速度',
      liveReady: '活饵已挂背钩，在船边游 · 点左键开离合放下去 · B 换钓组 · V 换一条饵鱼',
      liveDrop: '铅坠带着活饵往下沉 · 到想要的水层点左键合线',
      liveSoak: '活饵在下面游 · 按住左键收线 · 按住 F 放线 · 看声呐：大鱼的回波会朝饵升上来',
      liveNervous: '饵鱼慌了，竿尖在敲——有大鱼靠近，别动',
      liveTake: '吃饵了！线在走——数一两秒等它吞实，再点左键/空格刺鱼',
      topReady: '朝鸟群和炸水瞄准 · 按住左键蓄力，松开抛投 · V 换波爬/铅笔 · B 换钓组',
      topRetrieve: '按住左键收线 · 点右键抽一下（波爬：啵；铅笔：左右走狗）· 在炸水区里最容易炸',
      topStrike: '炸水了！别急，等竿上有分量——点左键/空格刺鱼',
      seaDive: '鱼往船底钻！把鼠标往反方向压竿，把它从船底拉出来，不然线会磨断'
    },
    signals: { bottom: '触底', take: '吃饵', boil: '炸水', knock: '敲竿', dive: '钻船底' },
    results: {
      early: '刺早了，饵被扯掉了', spit: '鱼把饵吐了', missBlow: '炸水了，但没咬到', baitDead: '活饵被咬死了', baitLost: '活饵被咬掉了'
    },
    toasts: {
      liveIn: (n) => `活舱 +1 · 现在有 ${n} 条饵鱼 · 按 B 换活饵钓组`,
      noLive: '活舱里没有饵鱼：先在海上钓几条小鱼（50 cm 以下），或从水族馆带一条',
      rigJig: '钓组：铁板', rigLive: '钓组：活饵（背钩 + 120 g 铅坠）', rigTop: '钓组：水面系（波爬 / 铅笔）',
      rigBusy: '先把钓组收上来再换', lineThin: '活饵钓的是大物，这根主线太细，容易断——去渔具店换粗线',
      topPopper: '水面系：波爬', topPencil: '水面系：铅笔（走狗）',
      baitNext: (n) => `换了一条饵鱼 · 活舱还剩 ${n} 条`, fromTank: '从水族馆带了一条做活饵',
      seaChum: '一把切块鱼饵撒下去：碎肉慢慢往下沉，水面拖出一道油花',
      boilOn: '远处有鸟群在扎水——鱼在追饵，抛过去！', boilOff: '鸟群散了',
      engaged: '合线', chafe: '线在船底磨断了——鱼钻船底时要反方向压竿'
    }
  },
  en: {
    hints: {
      seaReady: 'Click to throw the clutch and drop the jig · watch the sonar and click again at the fish · B changes rig',
      seaDrop: 'Clutch open: the jig sinks on a free drum under your thumb · click to engage at the fish',
      seaBottom: 'Bottom! The line went slack — click to engage and start working it',
      seaJig: 'Hold to reel · tap right click in rhythm to work the jig · hold F to open the clutch and let it sink · the wheel sets reel speed',
      liveReady: 'A live bait, hooked through the back, swims by the boat · click to open the clutch and send it down · B rig · V next bait',
      liveDrop: 'The sinker takes the bait down · click to engage at the depth you want',
      liveSoak: 'The bait swims below · hold to reel up · hold F to let line out · on the sonar a big mark rises toward the bait',
      liveNervous: 'The bait is panicking and the tip is knocking — something big is close. Wait',
      liveTake: 'It took it! Line is going — count one, two, then click or Space to set the hook',
      topReady: 'Aim at the birds and the boils · hold to load, release to cast · V popper/pencil · B rig',
      topRetrieve: 'Hold to reel · right click to work it (popper: chug; pencil: walk the dog) · strikes come in the boil',
      topStrike: 'Blow-up! Wait for the weight — then click or Space to set the hook',
      seaDive: 'It is diving for the keel! Push the mouse the other way to steer it out from under the boat, or the line will chafe'
    },
    signals: { bottom: 'Bottom', take: 'Take', boil: 'Boil', knock: 'Knock', dive: 'Diving' },
    results: {
      early: 'Too early: you pulled the bait away', spit: 'It dropped the bait', missBlow: 'It blew up on it and missed', baitDead: 'The bait was killed', baitLost: 'The bait was torn off'
    },
    toasts: {
      liveIn: (n) => `Live well +1 · ${n} baits · press B for the live-bait rig`,
      noLive: 'No baits in the live well: catch a few small fish at sea (under 50 cm) or bring one from the aquarium',
      rigJig: 'Rig: metal jig', rigLive: 'Rig: live bait (back-hooked, 120 g sinker)', rigTop: 'Rig: topwater (popper / pencil)',
      rigBusy: 'Wind the rig up before changing it', lineThin: 'Live bait is for big fish and this line is too light — the shop has heavier line',
      topPopper: 'Topwater: popper', topPencil: 'Topwater: pencil (walk the dog)',
      baitNext: (n) => `Fresh bait on · ${n} left in the well`, fromTank: 'Took a fish from the aquarium for bait',
      seaChum: 'A handful of cut bait goes over: chunks sink slowly and an oily slick spreads on the surface',
      boilOn: 'Birds working in the distance — fish are on the bait. Cast to it!', boilOff: 'The birds have scattered',
      engaged: 'Engaged', chafe: 'The line chafed through on the hull — steer a diving fish out with side pressure'
    }
  }
};

let done = false;
export function registerSeaText() {
  if (done) return;
  done = true;
  for (const lang of Object.keys(ADD)) {
    const T = TEXT[lang];
    if (!T) continue;
    for (const k of Object.keys(ADD[lang])) T[k] = Object.assign(T[k] || {}, ADD[lang][k]);
  }
}
