/* What a cook would really make of each catch, and where.

   Plain data, no three.js: the picker reads it to show only the dishes that suit the fish in
   hand, and the kitchen reads it to pick the recipe (the sequence of steps the cook plays out)
   and the plating. A dish names its recipe; one recipe can serve several dishes (清蒸鲈鱼 and
   清蒸石斑 are the same steps on a different fish).

   Kitchens (COOKS in cook_slimshi.js): siji 凤凰四季 (Cantonese, refined), jiahua 嘉华小吃 (the
   street fryer), niuti 老兵牛蹄 (old braise house), taomilao 淘米捞 (five-star open pass). */

/* families: how a cook groups the catch. A species not listed falls back by its look. */
export const FAMILY = {
  crucian: 'smallcarp', bream: 'smallcarp', tilapia: 'smallcarp',
  carp: 'carp', koi: 'carp', goldenkoi: 'carp',
  grasscarp: 'grasscarp', blackcarp: 'grasscarp',
  bighead: 'bighead',
  sharpbelly: 'tiny', loach: 'loach',
  bass: 'bass', seabass: 'bass', culter: 'bass', perch: 'perch', walleye: 'perch',
  mandarin: 'mandarin',
  snakehead: 'snakehead', catfish: 'catfish', burbot: 'catfish', pike: 'pike',
  rainbow: 'trout', browntrout: 'trout', char: 'trout', salmon: 'salmon',
  mackerel: 'mackerel', yellowtail: 'tuna', skipjack: 'tuna', bluefin: 'tuna', marlin: 'tuna', giant: 'tuna',
  seabream: 'reef', grouper: 'reef',
  hairtail: 'hairtail',
  prawn: 'prawn', crab: 'crab', squid: 'squid', scallop: 'scallop'
};
// seafood species by look, for catches whose id is not in SPECIES yet
export const SEAFOOD_IDS = { prawn: 'shrimp', crab: 'crab', squid: 'squid', scallop: 'scallop' };
export const LOOK_FAMILY = { shrimp: 'prawn', crab: 'crab', squid: 'squid', scallop: 'scallop' };

export const MEAL_BUFF_DURATION_MS = 20 * 60 * 1000;

/* Four culinary angling buff schools (四大食补垂钓流派).
   Higher catch quality (q) and kitchen/dish star rating scale the effect upward. */
export const DISH_BUFFS = {
  calm: {
    kind: 'calm',
    icon: '🍵',
    color: '#5ec8b8',
    titleZh: '定神明目',
    titleEn: 'Calm Focus',
    flavorZh: '清鲜润燥，浮漂微动尽收眼底',
    flavorEn: 'Clear broth, steady eyes on every float tremor',
    dishes: ['qingzheng', 'yutang', 'baizhuo'],
    base: { xpRate: 0.25, biteRate: 0.15, hookForgive: 0.20 }
  },
  power: {
    kind: 'power',
    icon: '🔥',
    color: '#e86838',
    titleZh: '腰马合一',
    titleEn: 'Grounded Stance',
    flavorZh: '浓油赤酱，气血充盈，遛大鱼稳如磐石',
    flavorEn: 'Rich braise and chilli heat: iron core against heavy runs',
    dishes: ['hongshao', 'duojiao', 'kaoyu', 'suancai'],
    base: { xpRate: 0.20, coinRate: 0.20, bigWeight: 0.18, lineMargin: 0.16, tireRate: 0.18, freeChum: 2 }
  },
  luck: {
    kind: 'luck',
    icon: '🌊',
    color: '#5ca4ff',
    titleZh: '海神眷顾',
    titleEn: "Poseidon's Grace",
    flavorZh: '海中至鲜引动潮汐气运，珍稀大物频频巡游',
    flavorEn: 'Oceanic delicacy draws rare trophies and leviathans into the swim',
    dishes: ['cishen', 'shanbei', 'xiangjiandaizi', 'qingzhengxie'],
    base: { rareWeightMin: 0.22, rareWeightMax: 0.32 }
  },
  bounty: {
    kind: 'bounty',
    icon: '🪙',
    color: '#f0b840',
    titleZh: '满载而归',
    titleEn: 'Bountiful Haul',
    flavorZh: '金黄酥香招财进宝，出锅即享食神品鉴赏金',
    flavorEn: 'Crisp golden feast: instant 1.35x gourmet bounty and richer fish sales',
    dishes: ['songshu', 'zha', 'youmen', 'jiaoyanxia', 'xiangjian', 'xiangjianxia', 'tieban', 'baochao'],
    base: { sellMin: 0.28, sellMax: 0.38, tastingMul: 1.35 }
  }
};

/* Food safety & culinary realism for blasted / asphyxiated dead catches (c.kind === 'dead'):
   raw sashimi (cishen) and Cantonese delicate steaming/poaching (qingzheng, baizhuo, etc.)
   strictly require live-landed catches; heavy-oil / heavy-fire braising, frying, grilling and
   spicy boiling turn dead fish into safe, hearty hot dishes. */
export const FORBIDDEN_DEAD_DISHES = new Set(['cishen', 'qingzheng', 'baizhuo', 'qingzhengxie', 'shanbei', 'yutang', 'songshu', 'xiangjian', 'xiangjianxia', 'xiangjiandaizi']);
export const DEAD_SAFE_DISHES = new Set(['hongshao', 'zha', 'kaoyu', 'suancai', 'duojiao', 'jiaoyanxia', 'youmen', 'tieban', 'baochao']);

export function isDeadCatch(c) {
  return !!(c && (c.kind === 'dead' || c.dead || c.carcass));
}

/* recipe: the choreography in the kitchen (cook_slimshi.js / recipes_slimshi.js).
   cooks: the kitchens that make it. fam: the families it is made from (or ids: species).
   steps: what the cook does, in order, for the picker's line and the caption.
   min/max: a length range in cm the dish makes sense for (a 30 cm crucian is soup, not sashimi). */
export const DISHES = [
  // ---- whole fish, steamed: scaled, scored, ginger and scallion, steamed, soy, hot oil
  { id: 'qingzheng', buff: 'calm', recipe: 'siji', zh: '清蒸鱼', en: 'Steamed whole fish', tpl: ['清蒸{f}', 'Steamed {f}'], cooks: ['siji'],
    fam: ['bass', 'mandarin', 'reef', 'perch', 'trout', 'smallcarp', 'carp', 'snakehead', 'grasscarp'], max: 70,
    name: { bass: ['清蒸鲈鱼', 'Steamed sea perch'], bream: ['清蒸武昌鱼', 'Steamed Wuchang bream'], grouper: ['清蒸石斑', 'Steamed grouper'] },
    stepsZh: ['刮鳞去腥', '背上划三刀', '姜丝葱段垫底', '大火蒸八分钟', '淋蒸鱼豉油', '热油一泼'],
    stepsEn: ['Scale and rinse', 'Three scores down the back', 'Ginger and scallion under it', 'Eight minutes over a hard boil', 'Steamed-fish soy', 'Hot oil poured over'] },
  // ---- 剁椒鱼头: the bighead's head split, buried in chopped red chilli, steamed
  { id: 'duojiao', buff: 'power', recipe: 'duojiao', zh: '剁椒鱼头', en: 'Chopped-chilli fish head', cooks: ['niuti', 'siji'],
    fam: ['bighead'], min: 40,
    stepsZh: ['斩下鱼头，对半劈开', '码盐，铺姜蒜', '剁椒厚厚盖满', '大火蒸十分钟', '撒葱花，热油激香'],
    stepsEn: ['Take off the head and split it', 'Salt, ginger and garlic', 'A thick blanket of chopped chilli', 'Ten minutes over a hard boil', 'Scallion and a ladle of hot oil'] },
  // ---- deep fried whole in the street: spice rub, oil, drain, paper
  { id: 'zha', buff: 'bounty', recipe: 'jiahua', zh: '椒盐炸鱼', en: 'Salt-and-pepper fried fish', tpl: ['椒盐{f}', 'Salt-and-pepper {f}'], cooks: ['jiahua'], max: 95,
    fam: ['smallcarp', 'tiny', 'loach', 'bass', 'perch', 'trout', 'salmon', 'mackerel', 'hairtail', 'carp', 'pike', 'catfish', 'reef', 'tuna'],
    name: { hairtail: ['干炸带鱼', 'Crisp-fried hairtail'], sharpbelly: ['酥炸小白条', 'Crisp-fried sharpbelly'], loach: ['干炸泥鳅', 'Crisp-fried loach'], crucian: ['酥炸小鲫鱼', 'Crisp-fried crucian'] },
    stepsZh: ['抹椒盐辣粉', '油温七成下锅', '翻面再炸', '捞起沥油', '牛皮纸一包'],
    stepsEn: ['Rub with salt, pepper and chilli', 'Into oil at 180 °C', 'Turn once', 'Lift and drain', 'Wrapped in paper'] },
  // ---- 烤鱼: butterflied, grilled over charcoal, then simmered in a tray of chilli oil
  { id: 'kaoyu', buff: 'power', recipe: 'kaoyu', zh: '万州烤鱼', en: 'Wanzhou grilled fish', cooks: ['jiahua'],
    fam: ['grasscarp', 'catfish', 'smallcarp', 'bass', 'carp', 'snakehead', 'trout', 'salmon', 'reef'], min: 28,
    stepsZh: ['开背摊平', '夹进烤网，炭火两面烤', '入铁盘', '红油、干辣椒、花椒浇上去', '小火咕嘟'],
    stepsEn: ['Split down the back and opened flat', 'In the wire clamp, both sides over charcoal', 'Into the iron tray', 'Red oil, dried chilli and Sichuan pepper over it', 'Left to bubble'] },
  // ---- red braise in the sand pot
  { id: 'hongshao', buff: 'power', recipe: 'niuti', zh: '红烧鱼', en: 'Red-braised fish', tpl: ['红烧{f}', 'Red-braised {f}'], cooks: ['niuti'],
    fam: ['carp', 'smallcarp', 'grasscarp', 'bass', 'catfish', 'hairtail', 'mandarin', 'snakehead', 'pike', 'bighead', 'mackerel', 'loach', 'tiny', 'perch', 'reef', 'trout', 'salmon', 'tuna'],
    ids: ['giant'],
    name: { mandarin: ['臭鳜鱼', 'Huizhou fermented mandarin fish'], catfish: ['铁锅炖鲶鱼', 'Iron-pot catfish'], koi: ['红烧鲤鱼', 'Red-braised carp'], goldenkoi: ['红烧鲤鱼', 'Red-braised carp'] },
    stepsZh: ['老卤烧开', '鱼下锅', '盖半边盖', '小火慢收', '起锅挂汁'],
    stepsEn: ['The old braising liquor up to a boil', 'Fish in', 'Lid half on', 'Reduced low and slow', 'Out, coated in the sauce'] },
  // ---- 酸菜鱼 / 水煮鱼: sliced thin, poached in the broth, hot oil over chilli
  { id: 'suancai', buff: 'power', recipe: 'suancai', zh: '酸菜鱼', en: 'Pickled-mustard fish', tpl: ['酸菜{f}', '{f} with pickled mustard'], cooks: ['niuti'],
    fam: ['grasscarp', 'snakehead', 'bass', 'catfish', 'carp', 'pike', 'perch', 'reef'], min: 30,
    name: { grasscarp: ['酸菜鱼', 'Pickled-mustard fish'], snakehead: ['酸菜黑鱼', 'Snakehead with pickled mustard'], catfish: ['水煮鲶鱼', 'Water-boiled catfish'], burbot: ['水煮江鳕', 'Water-boiled burbot'] },
    stepsZh: ['片下两扇鱼肉', '斜刀片成薄片', '酸菜下锅煮出汤', '鱼片滑进去，一烫就白', '盛进大碗', '干辣椒花椒，热油一淋'],
    stepsEn: ['Take off the two fillets', 'Slice thin on the bias', 'Pickled mustard simmered to a broth', 'The slices slid in: white in a moment', 'Into the big bowl', 'Dried chilli, Sichuan pepper, hot oil poured over'] },
  // ---- 鱼汤: fried both sides, boiling water, it turns milky
  { id: 'yutang', buff: 'calm', recipe: 'soup', zh: '豆腐鱼汤', en: 'Milky fish and tofu soup', tpl: ['{f}豆腐汤', '{f} and tofu soup'], cooks: ['niuti', 'siji'],
    fam: ['smallcarp', 'loach', 'perch', 'catfish', 'snakehead', 'tiny', 'reef'], max: 60,
    name: { snakehead: ['黑鱼汤', 'Snakehead soup'] },
    stepsZh: ['姜片煸香', '鱼两面煎黄', '冲一壶滚水', '大火滚到奶白', '豆腐下锅', '撒葱花出锅'],
    stepsEn: ['Ginger fried fragrant', 'Fish seared gold on both sides', 'A kettle of boiling water', 'Hard boil until milky white', 'Tofu in', 'Scallion, and into the bowl'] },
  // ---- 松鼠鳜鱼: head off, deboned, crosshatched, fried open, sweet and sour
  { id: 'songshu', buff: 'bounty', recipe: 'songshu', zh: '松鼠鱼', en: 'Squirrel-cut fish', tpl: ['松鼠{f}', 'Squirrel-cut {f}'], cooks: ['taomilao', 'siji'],
    fam: ['mandarin', 'carp', 'perch', 'bass'], min: 24, max: 70,
    name: { mandarin: ['松鼠鳜鱼', 'Squirrel-cut mandarin fish'], carp: ['糖醋鲤鱼', 'Sweet-and-sour carp'], koi: ['糖醋鲤鱼', 'Sweet-and-sour carp'], goldenkoi: ['糖醋鲤鱼', 'Sweet-and-sour carp'] },
    stepsZh: ['去头，剔出脊骨', '鱼肉剞十字花刀', '拍满生粉', '提尾下油锅，炸到开花', '摆成松鼠形', '浇番茄糖醋汁，撒松仁'],
    stepsEn: ['Head off, the backbone taken out', 'The flesh cut in a deep crosshatch', 'Dusted in starch', 'Held by the tail into the oil until it blooms', 'Set up like a squirrel', 'Sweet-and-sour tomato sauce, pine nuts'] },
  // ---- 香煎: filleted at the pass, skin crisped in butter
  { id: 'xiangjian', buff: 'bounty', recipe: 'taomilao', zh: '香煎鱼排', en: 'Pan-seared fillet', tpl: ['香煎{f}', 'Pan-seared {f}'], cooks: ['taomilao'],
    fam: ['bass', 'trout', 'salmon', 'perch', 'pike', 'reef', 'tuna', 'mackerel', 'catfish', 'mandarin', 'snakehead', 'grasscarp', 'carp'],
    stepsZh: ['沿脊骨片下鱼排', '鱼皮朝下入锅', '压平', '黄油百里香一勺一勺浇', '翻面出锅，摆在石板上'],
    stepsEn: ['Fillet along the spine', 'Skin down in the pan', 'Pressed flat', 'Basted with butter and thyme', 'Turned out on slate'] },
  // ---- 刺身: raw, sliced at the pass on ice
  { id: 'cishen', buff: 'luck', recipe: 'sashimi', zh: '刺身', en: 'Sashimi', tpl: ['{f}刺身', '{f} sashimi'], cooks: ['taomilao', 'siji'],
    fam: ['tuna', 'salmon', 'trout', 'reef', 'mackerel'], min: 25,
    name: { salmon: ['三文鱼刺身', 'Salmon sashimi'], bluefin: ['蓝鳍金枪鱼刺身', 'Bluefin tuna sashimi'], seabream: ['鲷鱼刺身', 'Sea bream sashimi'], mackerel: ['醋腌鲭鱼刺身', 'Cured mackerel sashimi'], giant: ['巨物刺身拼盘', 'Monster sashimi platter'] },
    stepsZh: ['取一块鱼柳', '柳刃刀一刀到底', '片片斜放', '碎冰萝卜丝紫苏垫底', '山葵、柠檬'],
    stepsEn: ['A block cut from the loin', 'The long knife drawn through in one stroke', 'Slices laid on the slant', 'On shaved ice, daikon and shiso', 'Wasabi and lemon'] },
  // ---- prawns
  { id: 'baizhuo', buff: 'calm', recipe: 'prawnBoil', zh: '白灼虾', en: 'Poached prawns', cooks: ['siji'], fam: ['prawn'],
    stepsZh: ['剪去虾须虾枪', '牙签挑出虾线', '姜葱滚水', '下虾，一弯一红就捞', '码盘，配豉油碟'],
    stepsEn: ['Snip the feelers and the beak', 'A toothpick draws out the vein', 'Ginger and scallion in the boiling water', 'In: out the moment they curl and turn red', 'Fanned on the plate with a soy dip'] },
  { id: 'jiaoyanxia', buff: 'bounty', recipe: 'prawnFry', zh: '椒盐虾', en: 'Salt-and-pepper prawns', cooks: ['jiahua'], fam: ['prawn'],
    stepsZh: ['剪须挑线', '拍干', '热油炸到壳酥', '蒜末辣椒椒盐翻炒', '出锅装纸'],
    stepsEn: ['Snip and devein', 'Patted dry', 'Fried until the shell is crisp', 'Tossed with garlic, chilli and pepper salt', 'Into the paper boat'] },
  { id: 'youmen', buff: 'bounty', recipe: 'prawnBraise', zh: '油焖大虾', en: 'Oil-braised prawns', cooks: ['niuti'], fam: ['prawn'],
    stepsZh: ['剪须挑线', '葱姜爆锅，下虾煎红', '压出虾脑红油', '料酒糖酱油焖', '大火收汁'],
    stepsEn: ['Snip and devein', 'Scallion and ginger, prawns in until red', 'Press the heads for the red oil', 'Wine, sugar and soy, lid on', 'Reduced on a high flame'] },
  { id: 'xiangjianxia', buff: 'bounty', recipe: 'prawnSear', zh: '黄油香煎虾仁', en: 'Butter-seared prawn', cooks: ['taomilao'], fam: ['prawn'],
    stepsZh: ['剪须', '剥去虾壳，留头留尾', '挑出虾线', '黄油起泡下锅', '百里香，一勺一勺浇', '石板摆盘'],
    stepsEn: ['Snip the feelers', 'Peel the body, head and tail left on', 'Draw out the vein', 'Into foaming butter', 'Thyme, basted by the spoonful', 'Laid on slate'] },
  // ---- crab
  { id: 'qingzhengxie', buff: 'luck', recipe: 'crabSteam', zh: '清蒸梭子蟹', en: 'Steamed swimming crab', cooks: ['siji', 'niuti'], fam: ['crab'],
    stepsZh: ['刷净', '草绳捆好', '肚皮朝上上笼', '大火蒸十二分钟，蟹壳转红', '姜醋汁'],
    stepsEn: ['Scrubbed clean', 'Tied with straw string', 'Belly up in the steamer', 'Twelve minutes on a hard boil until the shell turns red', 'Ginger and black vinegar'] },
  // ---- squid
  { id: 'tieban', buff: 'bounty', recipe: 'squidGriddle', zh: '铁板鱿鱼', en: 'Griddled squid', cooks: ['jiahua'], fam: ['squid'],
    stepsZh: ['去皮，鱿鱼筒剞花刀', '上铁板，一烫就卷', '刷酱', '撒孜然辣椒面', '剪段穿签'],
    stepsEn: ['Skinned; the body scored in a crosshatch', 'On the griddle: it curls in the heat', 'Brushed with sauce', 'Cumin and chilli', 'Snipped and skewered'] },
  { id: 'baochao', buff: 'bounty', recipe: 'squidWok', zh: '爆炒鱿鱼花', en: 'Wok-fried squid flowers', cooks: ['niuti', 'siji'], fam: ['squid'],
    stepsZh: ['鱿鱼筒剞十字花刀', '切块', '滚水一焯卷成花', '青红椒大火爆炒', '颠锅出锅'],
    stepsEn: ['The body scored in a crosshatch', 'Cut into pieces', 'Blanched: they roll into flowers', 'Stir-fried hard with peppers', 'Tossed and out'] },
  // ---- scallop
  { id: 'shanbei', buff: 'luck', recipe: 'scallopSteam', zh: '蒜蓉粉丝蒸扇贝', en: 'Scallops with garlic and glass noodles', cooks: ['siji', 'jiahua'], fam: ['scallop'],
    stepsZh: ['撬开扇贝', '剔去裙边内脏', '粉丝垫底，贝肉放回半壳', '蒜蓉铺满', '大火蒸五分钟', '葱花，热油一淋'],
    stepsEn: ['Open the shell', 'Trim away the skirt and gut', 'Glass noodles in the half shell, the scallop back on top', 'Covered in garlic', 'Five minutes over a hard boil', 'Scallion, hot oil poured over'] },
  { id: 'xiangjiandaizi', buff: 'luck', recipe: 'scallopSear', zh: '香煎带子', en: 'Seared scallops', cooks: ['taomilao'], fam: ['scallop'],
    stepsZh: ['撬开，取出贝柱', '吸干水分', '热锅一面煎到金黄', '黄油浇淋', '回壳摆盘'],
    stepsEn: ['Open, take out the muscle', 'Patted dry', 'Seared gold on one side in a hot pan', 'Basted with butter', 'Back on the shell to serve'] }
];
export const DISH = Object.fromEntries(DISHES.map((d) => [d.id, d]));

const DISH_ENRICH = {
  qingzheng: {
    flavorTagsZh: ['清鲜', '豉香', '葱姜', '本味'],
    flavorTagsEn: ['clean', 'soy aroma', 'ginger-scallion', 'natural sweetness'],
    signatureSpecies: ['bass', 'seabass', 'grouper'],
    signatureFamilies: ['bass', 'reef'],
    soulZh: '鲜甜靠蒸汽顶起，豉油与滚油只做点睛。',
    knifeWorkZh: '刀口宜匀不宜深，让蒸汽顺着背刀轻轻翻花。',
    heatRuleZh: '旺气急蒸，锅气足而不停留，出笼立刻激香。',
    finishCueZh: '葱姜三丝一亮，滚油过线即成席上头牌。',
    market: { coin: 0.16, kinship: 0.24, flavor: 0.15 }
  },
  duojiao: {
    flavorTagsZh: ['剁椒', '蒜香', '鲜辣', '胶质'],
    flavorTagsEn: ['chopped chilli', 'garlic', 'bright heat', 'gelatin-rich'],
    signatureSpecies: ['bighead'],
    signatureFamilies: ['bighead'],
    soulZh: '鱼头最吃胶香与剁椒蒸汽，咸鲜里带回甜。',
    knifeWorkZh: '劈头要准，断口整齐，椒浆才能吃住骨缝。',
    heatRuleZh: '先旺后稳，让椒香压住腥气又不蒸老鱼脑。',
    finishCueZh: '葱花起翠时，一勺热油把剁椒顶到最香。',
    market: { coin: 0.18, kinship: 0.18, flavor: 0.17 }
  },
  zha: {
    flavorTagsZh: ['椒盐', '酥脆', '街头烟火', '焦香'],
    flavorTagsEn: ['salt pepper', 'crisp', 'street stall', 'toasty'],
    signatureSpecies: ['hairtail', 'sharpbelly', 'crucian', 'loach'],
    signatureFamilies: ['hairtail', 'tiny', 'loach', 'smallcarp'],
    soulZh: '现炸现吃，外壳先响，后面才追上鱼肉的甜。',
    knifeWorkZh: '改刀为入味与受热，不求深，求均匀开口。',
    heatRuleZh: '七成油温脆皮定型，二次回炸才有纸包香。',
    finishCueZh: '起锅后三十秒内最金黄，椒盐要趁热挂住。',
    market: { coin: 0.24, kinship: 0.12, flavor: 0.18 }
  },
  kaoyu: {
    flavorTagsZh: ['炭火', '红油', '麻辣', '厚香'],
    flavorTagsEn: ['charcoal', 'chilli oil', 'numbing-spicy', 'deep savour'],
    signatureSpecies: ['grasscarp', 'catfish', 'snakehead'],
    signatureFamilies: ['grasscarp', 'catfish', 'snakehead'],
    soulZh: '烤香先上身，再靠红油与底汤把鱼肉养得发亮。',
    knifeWorkZh: '开背要平，鱼身展开后受火才均，后续也更吃汁。',
    heatRuleZh: '先猛火烤出焦边，再落盘小火咕嘟吃味。',
    finishCueZh: '干椒辣椒面遇热油复醒，桌边一闻就能勾人。',
    market: { coin: 0.22, kinship: 0.16, flavor: 0.19 }
  },
  hongshao: {
    flavorTagsZh: ['酱香', '浓油赤酱', '老卤', '挂汁'],
    flavorTagsEn: ['soy braise', 'rich glaze', 'master stock', 'lacquered'],
    signatureSpecies: ['mandarin', 'catfish', 'koi', 'goldenkoi'],
    signatureFamilies: ['mandarin', 'catfish', 'carp'],
    soulZh: '红烧吃的是挂汁的厚度，也是骨边回甘的尾味。',
    knifeWorkZh: '鱼体不断骨，表面留浅口，方便老卤层层咬住。',
    heatRuleZh: '先滚后收，小火慢挂，大火只用在最后亮汁。',
    finishCueZh: '锅铲一翻能看到琥珀色亮面，才算收得住。',
    market: { coin: 0.20, kinship: 0.18, flavor: 0.18 }
  },
  suancai: {
    flavorTagsZh: ['酸香', '椒麻', '滑嫩', '热油'],
    flavorTagsEn: ['pickled tang', 'peppercorn', 'silky', 'hot oil'],
    signatureSpecies: ['grasscarp', 'snakehead', 'catfish'],
    signatureFamilies: ['grasscarp', 'snakehead', 'catfish'],
    soulZh: '要的是鱼片滑、汤底亮、酸香先到鼻尖。',
    knifeWorkZh: '片鱼必须斜刀拉长，片片成弧，入口才会滑。',
    heatRuleZh: '汤底先武火煮开，滑片时立刻转柔，见白即起。',
    finishCueZh: '干辣椒花椒一响，整碗的香气才算真正站住。',
    market: { coin: 0.18, kinship: 0.22, flavor: 0.17 }
  },
  yutang: {
    flavorTagsZh: ['奶白', '豆腐', '姜香', '温润'],
    flavorTagsEn: ['milky broth', 'tofu', 'ginger', 'gentle'],
    signatureSpecies: ['crucian', 'bream', 'snakehead'],
    signatureFamilies: ['smallcarp', 'perch', 'snakehead'],
    soulZh: '奶白汤色不是奶，是胶质、脂香与滚汤一起乳化。',
    knifeWorkZh: '煎前只开浅口，保住鱼身完整，让汤色慢慢熬白。',
    heatRuleZh: '先武火冲白，再文火养厚，豆腐下锅后不宜再躁。',
    finishCueZh: '汤面见细白油花，撒一把葱花才最抚人胃口。',
    market: { coin: 0.14, kinship: 0.28, flavor: 0.13 }
  },
  songshu: {
    flavorTagsZh: ['糖醋', '花刀', '松仁', '酥壳'],
    flavorTagsEn: ['sweet sour', 'crosshatch', 'pine nuts', 'crisp shell'],
    signatureSpecies: ['mandarin', 'carp', 'koi', 'goldenkoi'],
    signatureFamilies: ['mandarin', 'carp', 'perch'],
    soulZh: '松鼠鱼最动人的是花刀炸开那一瞬，汁再亮也得先靠刀。',
    knifeWorkZh: '十字花刀要深浅一致，既开花也绝不能断尾塌身。',
    heatRuleZh: '大火迅炸定花，复炸补脆，糖醋汁最后薄挂一层就够。',
    finishCueZh: '酱汁顺着花刀落下，壳还要听得到轻脆回响。',
    market: { coin: 0.28, kinship: 0.16, flavor: 0.20 }
  },
  xiangjian: {
    flavorTagsZh: ['金黄脆皮', '黄油', '香草', '细嫩'],
    flavorTagsEn: ['golden skin', 'butter', 'herbs', 'tender'],
    signatureSpecies: ['tuna', 'salmon', 'trout', 'bass'],
    signatureFamilies: ['tuna', 'salmon', 'trout', 'bass'],
    soulZh: '鱼皮一定要先响，再让黄油和香草把香气包起来。',
    knifeWorkZh: '去骨取排要干净利落，鱼皮面完整才煎得出整片镜面。',
    heatRuleZh: '前段稳压逼脆，后段翻面只借余热，黄油多次浇淋。',
    finishCueZh: '皮面金如琥珀、边缘轻卷，石板出盘才有高级感。',
    market: { coin: 0.22, kinship: 0.16, flavor: 0.18 }
  },
  cishen: {
    flavorTagsZh: ['脂香', '冰鲜', '薄切', '回甘'],
    flavorTagsEn: ['fatty', 'iced freshness', 'thin slice', 'sweet finish'],
    signatureSpecies: ['bluefin', 'salmon', 'yellowtail', 'seabream', 'mackerel', 'giant'],
    signatureFamilies: ['tuna', 'salmon', 'reef', 'mackerel'],
    soulZh: '刺身靠的是脂香、刀路和温差，所有多余动作都在减分。',
    knifeWorkZh: '柳刃一刀到底，断面要亮，纹理不能被来回锯碎。',
    heatRuleZh: '不经火，只讲究冰台与出刀节奏，鲜度本身就是火候。',
    finishCueZh: '碎冰、紫苏、柠檬衬底，鱼面仍要像新切开的晨光。',
    market: { coin: 0.20, kinship: 0.30, flavor: 0.22 }
  },
  baizhuo: {
    flavorTagsZh: ['清甜', '弹嫩', '姜葱', '原鲜'],
    flavorTagsEn: ['sweet clean', 'bouncy', 'ginger-scallion', 'natural brine'],
    signatureSpecies: ['prawn'],
    signatureFamilies: ['prawn'],
    soulZh: '白灼要快，差几秒就从鲜甜弹口变成老紧。',
    knifeWorkZh: '剪须挑线只为入口利落，越少破坏越能留住清甜。',
    heatRuleZh: '滚水旺气，虾身一弯一红立刻起锅，绝不恋锅。',
    finishCueZh: '盘里排成弧扇，豉油小碟一放，粤味就齐了。',
    market: { coin: 0.15, kinship: 0.22, flavor: 0.13 }
  },
  jiaoyanxia: {
    flavorTagsZh: ['椒盐', '蒜酥', '焦脆', '夜宵'],
    flavorTagsEn: ['pepper salt', 'garlic crisp', 'crunchy', 'night market'],
    signatureSpecies: ['prawn'],
    signatureFamilies: ['prawn'],
    soulZh: '壳酥肉弹、蒜香挂住，这才是摊头一口封神。',
    knifeWorkZh: '开背去线干净，壳面拍干，才能炸得轻脆不回软。',
    heatRuleZh: '油温先高后稳，翻炒阶段火力要猛，锅边香最要命。',
    finishCueZh: '纸船一端起，椒盐蒜酥的热香就该先扑出来。',
    market: { coin: 0.24, kinship: 0.10, flavor: 0.17 }
  },
  youmen: {
    flavorTagsZh: ['酱红', '虾脑香', '焖汁', '甜咸'],
    flavorTagsEn: ['red glaze', 'prawn head butter', 'braised sauce', 'sweet savoury'],
    signatureSpecies: ['prawn'],
    signatureFamilies: ['prawn'],
    soulZh: '好吃的油焖大虾，真正的灵魂在虾脑红油压出来的那一下。',
    knifeWorkZh: '虾背开线要直，既为了入味，也为了焖后仍旧挺身。',
    heatRuleZh: '先煎出红油，再焖入酱香，末段大火收亮。',
    finishCueZh: '锅里红亮见底，酱汁勾在虾壳上才算到位。',
    market: { coin: 0.22, kinship: 0.12, flavor: 0.18 }
  },
  xiangjianxia: {
    flavorTagsZh: ['黄油', '弹嫩', '海盐', '精致'],
    flavorTagsEn: ['butter', 'springy', 'sea salt', 'refined'],
    signatureSpecies: ['prawn'],
    signatureFamilies: ['prawn'],
    soulZh: '黄油香煎虾仁要吃到壳香、虾甜和黄油泡沫的圆润。',
    knifeWorkZh: '剥壳留头尾，线去得干净，虾身才会弯得漂亮。',
    heatRuleZh: '高温短煎定边，再借黄油泡沫慢慢浇熟中心。',
    finishCueZh: '石板上排得像月牙，微微见汁才显得矜贵。',
    market: { coin: 0.20, kinship: 0.15, flavor: 0.17 }
  },
  qingzhengxie: {
    flavorTagsZh: ['蟹鲜', '姜醋', '蒸汽', '回甜'],
    flavorTagsEn: ['crab sweetness', 'ginger vinegar', 'steam', 'sweet finish'],
    signatureSpecies: ['crab'],
    signatureFamilies: ['crab'],
    soulZh: '蒸蟹最怕火过，肉水一收，蟹膏的香就只剩半截。',
    knifeWorkZh: '绑绳与摆位比刀工更关键，肚皮朝上才能稳住膏汁。',
    heatRuleZh: '旺蒸熟透但不拖时，起盖立刻走桌，鲜味不回坠。',
    finishCueZh: '壳转朱红、姜醋刚调好时，就是开席的秒点。',
    market: { coin: 0.16, kinship: 0.26, flavor: 0.16 }
  },
  tieban: {
    flavorTagsZh: ['孜然', '酱香', '卷花', '铁板炙香'],
    flavorTagsEn: ['cumin', 'sauce glaze', 'curled flower', 'griddle char'],
    signatureSpecies: ['squid'],
    signatureFamilies: ['squid'],
    soulZh: '铁板鱿鱼拼的是火边香和卷花口感，慢一秒都不对。',
    knifeWorkZh: '花刀要密但不断，受热后才会卷得像开花。',
    heatRuleZh: '铁板必须够猛，一烫即卷，刷酱后再追一层焦边。',
    finishCueZh: '孜然辣面撒下去的一瞬，夜市灵魂就回来了。',
    market: { coin: 0.23, kinship: 0.10, flavor: 0.18 }
  },
  baochao: {
    flavorTagsZh: ['镬气', '脆嫩', '椒香', '爆炒'],
    flavorTagsEn: ['wok hei', 'crisp tender', 'pepper aroma', 'flash fry'],
    signatureSpecies: ['squid'],
    signatureFamilies: ['squid'],
    soulZh: '爆炒鱿鱼花吃的就是脆口和镬气，过火就老。',
    knifeWorkZh: '十字花刀和切块尺寸决定了卷花是否齐整。',
    heatRuleZh: '先焯后爆，大火快进快出，锅气必须干净利落。',
    finishCueZh: '青红椒映着油亮鱿鱼花，一抖锅就该出盘。',
    market: { coin: 0.19, kinship: 0.14, flavor: 0.17 }
  },
  shanbei: {
    flavorTagsZh: ['蒜蓉', '粉丝', '贝鲜', '热油'],
    flavorTagsEn: ['garlic', 'glass noodles', 'shellfish sweet', 'hot oil'],
    signatureSpecies: ['scallop'],
    signatureFamilies: ['scallop'],
    soulZh: '蒜蓉扇贝最迷人的是贝柱甜、粉丝吸汁和一泼热油的香。',
    knifeWorkZh: '开壳取肉讲究完整与洁净，裙边内脏去得越净越显甜。',
    heatRuleZh: '蒸制很短，只求刚熟，过火贝柱立刻发韧。',
    finishCueZh: '蒜蓉金、葱花绿、热油响，整壳端上就足够体面。',
    market: { coin: 0.18, kinship: 0.26, flavor: 0.17 }
  },
  xiangjiandaizi: {
    flavorTagsZh: ['奶油', '金边', '贝柱甜', '回壳摆盘'],
    flavorTagsEn: ['butter', 'golden edge', 'scallop sweetness', 'shell plating'],
    signatureSpecies: ['scallop'],
    signatureFamilies: ['scallop'],
    soulZh: '带子一面金黄、一面柔嫩，才会显出高级餐厅的分寸感。',
    knifeWorkZh: '取贝柱时保持圆整，吸干表面水分，边缘才能起壳。',
    heatRuleZh: '只煎一面定色，再靠黄油余温补熟中心。',
    finishCueZh: '回壳那一刻留一点黄油亮线，观感才最贵气。',
    market: { coin: 0.20, kinship: 0.22, flavor: 0.19 }
  }
};

for (const d of DISHES) {
  const extra = DISH_ENRICH[d.id] || {};
  d.flavorTagsZh = extra.flavorTagsZh || [d.zh];
  d.flavorTagsEn = extra.flavorTagsEn || [d.en];
  d.signatureSpecies = extra.signatureSpecies || [];
  d.signatureFamilies = extra.signatureFamilies || [];
  d.soulZh = extra.soulZh || `${d.zh}讲究火候与本味相衬。`;
  d.knifeWorkZh = extra.knifeWorkZh || '刀工宜整洁利落，让受热与入味都更均匀。';
  d.heatRuleZh = extra.heatRuleZh || '火力先稳后准，别让香气与水分跑掉。';
  d.finishCueZh = extra.finishCueZh || '临出锅补上最后一抹香气与亮泽。';
  d.market = { coin: 0.12, kinship: 0.12, flavor: 0.10, ...(extra.market || {}) };
}

const FRESHNESS_BANDS = [
  { min: 96, key: 'imperial', labelZh: '御鲜正当时', labelEn: 'Imperial peak', tone: '#f0a84a', premium: 0.20, descZh: '肌理挺、回甜长，适合走最清贵的刀路。', descEn: 'Tight texture and long sweetness: worthy of the finest cuts.' },
  { min: 88, key: 'jade', labelZh: '玉润上鲜', labelEn: 'Jade fresh', tone: '#7fc8a0', premium: 0.15, descZh: '鲜味饱满，适合直接打主味。', descEn: 'Full fresh character, ideal for showcasing the fish itself.' },
  { min: 76, key: 'silk', labelZh: '丝润当令', labelEn: 'Silken season', tone: '#79b5d8', premium: 0.10, descZh: '可做细腻席菜，也能撑住红油浓味。', descEn: 'Balanced enough for delicate or robust preparations.' },
  { min: 62, key: 'hearth', labelZh: '烟火稳鲜', labelEn: 'Hearth fresh', tone: '#a9987a', premium: 0.06, descZh: '适合煎炸焖烧，把家常香气做扎实。', descEn: 'Best when fried, seared or braised into comfort-food depth.' },
  { min: 0, key: 'rustic', labelZh: '灶边家常', labelEn: 'Rustic', tone: '#8f7e72', premium: 0.03, descZh: '更依赖酱香与火力收住风味。', descEn: 'Needs sauce and heat to gather the flavour together.' }
];

export function freshnessOf(catchObj = null) {
  const raw = Number(catchObj && catchObj.q != null ? catchObj.q : 50) || 0;
  const score = Math.max(28, Math.min(100, Math.round(raw)));
  const band = FRESHNESS_BANDS.find((b) => score >= b.min) || FRESHNESS_BANDS[FRESHNESS_BANDS.length - 1];
  return {
    score,
    key: band.key,
    labelZh: band.labelZh,
    labelEn: band.labelEn,
    tone: band.tone,
    premium: band.premium,
    descZh: band.descZh,
    descEn: band.descEn
  };
}

function affinityRewardBias(buff) {
  switch (buff) {
    case 'calm': return { coin: 0.03, kinship: 0.08 };
    case 'power': return { coin: 0.06, kinship: 0.04 };
    case 'luck': return { coin: 0.04, kinship: 0.10 };
    case 'bounty': return { coin: 0.10, kinship: 0.02 };
    default: return { coin: 0.04, kinship: 0.04 };
  }
}

function kitchenBaseStars(kitchen) {
  return kitchen === 'taomilao' ? 4.35 : 4.0;
}

export function dishAffinityOf(dishId, catchObj = null, opts = {}) {
  const d = (dishId && typeof dishId === 'object') ? dishId : DISH[dishId] || null;
  if (!d) {
    const fresh = freshnessOf(catchObj);
    return {
      score: fresh.score,
      perfectMatch: false,
      exactNamedMatch: false,
      fitLabelZh: '家常出品',
      fitSummaryZh: '稳妥起锅，重在火候与调味。',
      fitTone: fresh.tone,
      projectedStars: 4,
      projectedStarsText: '★★★★',
      freshness: fresh,
      flavorPremiumMul: 1 + fresh.premium,
      coinBonus: 0.12,
      kinshipBonus: 0.10
    };
  }
  const id = catchObj && catchObj.id;
  const look = opts.look || (catchObj && catchObj.look) || null;
  const fam = familyOf(id, look);
  const fresh = freshnessOf(catchObj);
  const rarity = Math.max(0, Math.min(5, Number(catchObj && catchObj.rarity) || 0));
  const dead = isDeadCatch(catchObj);
  const exactNamedMatch = !!(d.name && id && d.name[id]);
  const exactIdMatch = !!(d.ids && id && d.ids.includes(id));
  const perfectMatch = !!((id && d.signatureSpecies.includes(id)) || d.signatureFamilies.includes(fam));
  const familyMatch = !!(d.fam && d.fam.includes(fam));
  const bias = affinityRewardBias(d.buff);
  const kitchen = opts.kitchen || (d.cooks && d.cooks[0]) || 'siji';
  const baseStars = kitchenBaseStars(kitchen);
  const starLift = perfectMatch ? 1.0 : (exactNamedMatch || exactIdMatch) ? 0.55 : familyMatch ? 0.28 : 0.0;
  const freshnessLift = (fresh.score - 72) / 62;
  const rarityLift = rarity * 0.08;
  const deadPenalty = dead ? 0.35 : 0;
  const projectedStars = Math.max(3, Math.min(5, Math.round((baseStars + starLift + freshnessLift + rarityLift - deadPenalty) * 2) / 2));
  const flavorPremiumMul = +(1 + fresh.premium + d.market.flavor + (perfectMatch ? 0.25 : (exactNamedMatch || exactIdMatch) ? 0.12 : familyMatch ? 0.08 : 0.04)).toFixed(3);
  const coinBonus = +(d.market.coin + bias.coin + Math.max(0, fresh.score - 70) * 0.0018 + (perfectMatch ? 0.07 : familyMatch ? 0.025 : 0)).toFixed(3);
  const kinshipBonus = +(d.market.kinship + bias.kinship + Math.max(0, fresh.score - 70) * 0.0014 + (perfectMatch ? 0.05 : exactNamedMatch ? 0.02 : 0)).toFixed(3);
  const fitLabelZh = perfectMatch ? '★ 本命绝配' : (exactNamedMatch || exactIdMatch) ? '招牌对味' : familyMatch ? '应季相宜' : '稳妥出品';
  const fitSummaryZh = perfectMatch
    ? '额外 +1 星潜力与 +25% 鲜味溢价，最适合冲击席间名菜。'
    : (exactNamedMatch || exactIdMatch)
      ? '物种与做法贴脸契合，刀工与火候更容易拔高。'
      : familyMatch
        ? '路子顺、容错高，能稳定做出讨喜口碑。'
        : '适合走保守火候，靠调味与摆盘收住表现。';
  const score = Math.round(
    46 +
    fresh.score * 0.26 +
    rarity * 3 +
    (perfectMatch ? 18 : (exactNamedMatch || exactIdMatch) ? 11 : familyMatch ? 6 : 0) -
    (dead ? 8 : 0)
  );
  return {
    dishId: d.id,
    score: Math.max(40, Math.min(100, score)),
    perfectMatch,
    exactNamedMatch,
    familyMatch,
    fitLabelZh,
    fitSummaryZh,
    fitTone: perfectMatch ? '#f0b04c' : (exactNamedMatch || exactIdMatch) ? '#86c38b' : familyMatch ? '#8eb7d8' : '#b4a08c',
    projectedStars,
    projectedStarsText: '★★★★★'.slice(0, Math.round(projectedStars)) || '★★★★',
    freshness: fresh,
    flavorPremiumMul,
    coinBonus,
    kinshipBonus,
    flavorTagsZh: d.flavorTagsZh || [d.zh],
    soulZh: d.soulZh,
    knifeWorkZh: d.knifeWorkZh,
    heatRuleZh: d.heatRuleZh,
    finishCueZh: d.finishCueZh
  };
}

const DISH_TO_BUFF = Object.fromEntries(
  Object.values(DISH_BUFFS).flatMap((b) => b.dishes.map((id) => [id, b.kind]))
);

/* Resolve the exact meal buff spec & scaled numbers for a dish + catch. */
export function dishBuffOf(dishId, catchObj = null, opts = {}) {
  const d = (dishId && typeof dishId === 'object') ? dishId : DISH[dishId] || null;
  const resolvedId = d ? d.id : (typeof dishId === 'string' ? dishId : 'qingzheng');
  const kind = (d && d.buff) || DISH_TO_BUFF[resolvedId] || 'calm';
  const def = DISH_BUFFS[kind] || DISH_BUFFS.calm;
  const q = Math.max(0, Math.min(100, Number(catchObj && catchObj.q != null ? catchObj.q : 50) || 0));
  const rarity = Math.max(0, Math.min(5, Number(catchObj && catchObj.rarity) || 0));
  const fiveStarKitchen = opts.kitchen === 'taomilao' || (!opts.kitchen && d && d.cooks && d.cooks[0] === 'taomilao');
  const baseStars = opts.stars != null ? Number(opts.stars) : (fiveStarKitchen ? 5 : 4);
  const stars = Math.max(1, Math.min(5, Math.round(baseStars + (q >= 88 && rarity >= 3 && baseStars < 5 ? 1 : 0))));
  const tier = Math.max(0, Math.min(1, (q / 100) * 0.72 + (stars >= 5 ? 0.20 : 0) + rarity * 0.03));
  const potency = Math.max(0.2, Math.min(1.5, opts.potency != null ? Number(opts.potency) : 1));
  const mul = +((1 + tier * 0.35) * potency).toFixed(3);
  const pct = (v) => `${Math.round(v * 100)}%`;

  let bonuses = {};
  let descZh = '';
  let descEn = '';

  if (kind === 'calm') {
    const xpRate = +(def.base.xpRate * mul).toFixed(3);
    const biteRate = +(def.base.biteRate * mul).toFixed(3);
    const hookForgive = +(def.base.hookForgive * mul).toFixed(3);
    bonuses = { xpRate, biteRate, hookForgive };
    descZh = `经验 +${pct(xpRate)} · 咬口频率 +${pct(biteRate)} · 刺鱼/自挂容错 +${pct(hookForgive)}`;
    descEn = `XP +${pct(xpRate)} · Bite rate +${pct(biteRate)} · Strike/self-hook forgive +${pct(hookForgive)}`;
  } else if (kind === 'power') {
    const xpRate = +(def.base.xpRate * mul).toFixed(3);
    const coinRate = +(def.base.coinRate * mul).toFixed(3);
    const bigWeight = +(def.base.bigWeight * mul).toFixed(3);
    const lineMargin = +(def.base.lineMargin * mul).toFixed(3);
    const tireRate = +(def.base.tireRate * mul).toFixed(3);
    const freeChum = potency >= 0.9 ? (stars >= 5 && q >= 85 ? 3 : 2) : 1;
    bonuses = { xpRate, coinRate, bigWeight, lineMargin, tireRate, freeChum };
    descZh = `抗拉余量 +${pct(lineMargin)} · 耗鱼体力 +${pct(tireRate)} · 金币/经验 +${pct(xpRate)} · 大鱼权重 +${pct(bigWeight)}${potency >= 0.9 ? ` · 赠秘制窝料 ×${freeChum}` : ''}`;
    descEn = `Line margin +${pct(lineMargin)} · Stamina drain +${pct(tireRate)} · Coins/XP +${pct(xpRate)} · Big fish +${pct(bigWeight)}${potency >= 0.9 ? ` · +${freeChum} secret chum` : ''}`;
  } else if (kind === 'luck') {
    const span = def.base.rareWeightMin + (def.base.rareWeightMax - def.base.rareWeightMin) * tier;
    const rareWeight = +(span * potency).toFixed(3);
    const giantWeight = +(span * potency).toFixed(3);
    bonuses = { rareWeight, giantWeight };
    descZh = `稀有鱼（R≥2）与巨物权重 +${pct(rareWeight)}（与好友亲密度叠加）`;
    descEn = `Rare (R≥2) & giant weight +${pct(rareWeight)} (stacks with friend kinship)`;
  } else {
    const span = def.base.sellMin + (def.base.sellMax - def.base.sellMin) * tier;
    const sellBonus = +(span * potency).toFixed(3);
    const tastingMul = potency >= 0.9 ? def.base.tastingMul : 0;
    bonuses = { sellBonus, tastingMul };
    descZh = potency >= 0.9
      ? `卖鱼金币 +${pct(sellBonus)} · 出锅立返 ${tastingMul}x 食神品鉴赏金`
      : `卖鱼金币 +${pct(sellBonus)}（设宴余香）`;
    descEn = potency >= 0.9
      ? `Fish sale +${pct(sellBonus)} · Instant ${tastingMul}x gourmet tasting bounty`
      : `Fish sale +${pct(sellBonus)} (banquet lingering aroma)`;
  }

  return {
    kind,
    dishId: resolvedId,
    icon: def.icon,
    color: def.color,
    titleZh: def.titleZh,
    titleEn: def.titleEn,
    flavorZh: def.flavorZh,
    flavorEn: def.flavorEn,
    descZh,
    descEn,
    mul,
    tier: +tier.toFixed(3),
    stars,
    durationMs: opts.durationMs || MEAL_BUFF_DURATION_MS,
    bonuses
  };
}

/* the family of a catch: by id, else by its look */
export function familyOf(id, look = null) {
  if (FAMILY[id]) return FAMILY[id];
  if (look && LOOK_FAMILY[look]) return LOOK_FAMILY[look];
  return 'smallcarp';
}

/* dishes a kitchen makes from this catch (c: { id, lengthCm, kind }, cookKey optional, look optional) */
export function dishesFor(c, cookKey = null, look = null) {
  const id = c && c.id, len = (c && c.lengthCm) || 0, fam = familyOf(id, look || (c && c.look));
  const dead = isDeadCatch(c);
  const list = DISHES.filter((d) => {
    if (cookKey && !d.cooks.includes(cookKey)) return false;
    if (dead) {
      if (FORBIDDEN_DEAD_DISHES.has(d.id) || !DEAD_SAFE_DISHES.has(d.id)) return false;
    }
    const matchesSpecies = (d.ids && d.ids.includes(id)) || (d.fam && d.fam.includes(fam));
    if (!matchesSpecies) return false;
    // for dead fish rescued into heavy-heat dishes, relax min slightly if needed so small blasted fish still cook
    const minLen = dead && (d.id === 'kaoyu' || d.id === 'suancai') ? d.min * 0.85 : d.min;
    if (minLen && len && len < minLen) return false;
    if (d.max && len && len > d.max) return false;
    return true;
  });
  return list
    .map((d, i) => ({ d, i, score: dishAffinityOf(d, c, { kitchen: cookKey, look }).score }))
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((x) => x.d);
}

/* the kitchens that can do anything with it, in COOKS order */
export function cooksFor(c, keys = ['siji', 'jiahua', 'niuti', 'taomilao'], look = null) {
  return keys.filter((k) => dishesFor(c, k, look).length > 0);
}

/* the dish to cook when only a kitchen was chosen */
export function defaultDish(c, cookKey, look = null) {
  const list = dishesFor(c, cookKey, look);
  return list.length ? list[0] : null;
}

/* the name of a dish for this catch, e.g. 清蒸鲈鱼: a name kept for the species (by id),
   else the dish's pattern with the fish's name in it (清蒸 + 鳊鱼), else the dish's own name */
export function dishName(d, c, lang = 'zh', speciesZh = '', speciesEn = '', look = null) {
  if (!d) return '';
  const id = c && c.id;
  void familyOf(id, look);
  const n = d.name && d.name[id];
  if (n) return lang === 'zh' ? n[0] : n[1];
  const f = lang === 'zh' ? speciesZh : speciesEn;
  if (d.tpl && f) return d.tpl[lang === 'zh' ? 0 : 1].replace('{f}', lang === 'zh' ? f : f.toLowerCase());
  return lang === 'zh' ? d.zh : d.en;
}
