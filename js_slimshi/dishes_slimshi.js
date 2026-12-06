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

/* recipe: the choreography in the kitchen (cook_slimshi.js / recipes_slimshi.js).
   cooks: the kitchens that make it. fam: the families it is made from (or ids: species).
   steps: what the cook does, in order, for the picker's line and the caption.
   min/max: a length range in cm the dish makes sense for (a 30 cm crucian is soup, not sashimi). */
export const DISHES = [
  // ---- whole fish, steamed: scaled, scored, ginger and scallion, steamed, soy, hot oil
  { id: 'qingzheng', recipe: 'siji', zh: '清蒸鱼', en: 'Steamed whole fish', tpl: ['清蒸{f}', 'Steamed {f}'], cooks: ['siji'],
    fam: ['bass', 'mandarin', 'reef', 'perch', 'trout', 'smallcarp', 'carp', 'snakehead', 'grasscarp'], max: 70,
    name: { bass: ['清蒸鲈鱼', 'Steamed sea perch'], bream: ['清蒸武昌鱼', 'Steamed Wuchang bream'], grouper: ['清蒸石斑', 'Steamed grouper'] },
    stepsZh: ['刮鳞去腥', '背上划三刀', '姜丝葱段垫底', '大火蒸八分钟', '淋蒸鱼豉油', '热油一泼'],
    stepsEn: ['Scale and rinse', 'Three scores down the back', 'Ginger and scallion under it', 'Eight minutes over a hard boil', 'Steamed-fish soy', 'Hot oil poured over'] },
  // ---- 剁椒鱼头: the bighead's head split, buried in chopped red chilli, steamed
  { id: 'duojiao', recipe: 'duojiao', zh: '剁椒鱼头', en: 'Chopped-chilli fish head', cooks: ['niuti', 'siji'],
    fam: ['bighead'], min: 40,
    stepsZh: ['斩下鱼头，对半劈开', '码盐，铺姜蒜', '剁椒厚厚盖满', '大火蒸十分钟', '撒葱花，热油激香'],
    stepsEn: ['Take off the head and split it', 'Salt, ginger and garlic', 'A thick blanket of chopped chilli', 'Ten minutes over a hard boil', 'Scallion and a ladle of hot oil'] },
  // ---- deep fried whole in the street: spice rub, oil, drain, paper
  { id: 'zha', recipe: 'jiahua', zh: '椒盐炸鱼', en: 'Salt-and-pepper fried fish', tpl: ['椒盐{f}', 'Salt-and-pepper {f}'], cooks: ['jiahua'], max: 95,
    fam: ['smallcarp', 'tiny', 'loach', 'bass', 'perch', 'trout', 'mackerel', 'hairtail', 'carp', 'pike', 'catfish', 'reef'],
    name: { hairtail: ['干炸带鱼', 'Crisp-fried hairtail'], sharpbelly: ['酥炸小白条', 'Crisp-fried sharpbelly'], loach: ['干炸泥鳅', 'Crisp-fried loach'], crucian: ['酥炸小鲫鱼', 'Crisp-fried crucian'] },
    stepsZh: ['抹椒盐辣粉', '油温七成下锅', '翻面再炸', '捞起沥油', '牛皮纸一包'],
    stepsEn: ['Rub with salt, pepper and chilli', 'Into oil at 180 °C', 'Turn once', 'Lift and drain', 'Wrapped in paper'] },
  // ---- 烤鱼: butterflied, grilled over charcoal, then simmered in a tray of chilli oil
  { id: 'kaoyu', recipe: 'kaoyu', zh: '万州烤鱼', en: 'Wanzhou grilled fish', cooks: ['jiahua'],
    fam: ['grasscarp', 'catfish', 'smallcarp', 'bass', 'carp', 'snakehead'], min: 28,
    stepsZh: ['开背摊平', '夹进烤网，炭火两面烤', '入铁盘', '红油、干辣椒、花椒浇上去', '小火咕嘟'],
    stepsEn: ['Split down the back and opened flat', 'In the wire clamp, both sides over charcoal', 'Into the iron tray', 'Red oil, dried chilli and Sichuan pepper over it', 'Left to bubble'] },
  // ---- red braise in the sand pot
  { id: 'hongshao', recipe: 'niuti', zh: '红烧鱼', en: 'Red-braised fish', tpl: ['红烧{f}', 'Red-braised {f}'], cooks: ['niuti'],
    fam: ['carp', 'smallcarp', 'grasscarp', 'catfish', 'hairtail', 'mandarin', 'snakehead', 'pike', 'bighead', 'mackerel', 'loach', 'tiny', 'perch'],
    ids: ['giant'],
    name: { mandarin: ['臭鳜鱼', 'Huizhou fermented mandarin fish'], catfish: ['铁锅炖鲶鱼', 'Iron-pot catfish'], koi: ['红烧鲤鱼', 'Red-braised carp'], goldenkoi: ['红烧鲤鱼', 'Red-braised carp'] },
    stepsZh: ['老卤烧开', '鱼下锅', '盖半边盖', '小火慢收', '起锅挂汁'],
    stepsEn: ['The old braising liquor up to a boil', 'Fish in', 'Lid half on', 'Reduced low and slow', 'Out, coated in the sauce'] },
  // ---- 酸菜鱼 / 水煮鱼: sliced thin, poached in the broth, hot oil over chilli
  { id: 'suancai', recipe: 'suancai', zh: '酸菜鱼', en: 'Pickled-mustard fish', tpl: ['酸菜{f}', '{f} with pickled mustard'], cooks: ['niuti'],
    fam: ['grasscarp', 'snakehead', 'bass', 'catfish', 'carp', 'pike', 'perch'], min: 30,
    name: { grasscarp: ['酸菜鱼', 'Pickled-mustard fish'], snakehead: ['酸菜黑鱼', 'Snakehead with pickled mustard'], catfish: ['水煮鲶鱼', 'Water-boiled catfish'], burbot: ['水煮江鳕', 'Water-boiled burbot'] },
    stepsZh: ['片下两扇鱼肉', '斜刀片成薄片', '酸菜下锅煮出汤', '鱼片滑进去，一烫就白', '盛进大碗', '干辣椒花椒，热油一淋'],
    stepsEn: ['Take off the two fillets', 'Slice thin on the bias', 'Pickled mustard simmered to a broth', 'The slices slid in: white in a moment', 'Into the big bowl', 'Dried chilli, Sichuan pepper, hot oil poured over'] },
  // ---- 鱼汤: fried both sides, boiling water, it turns milky
  { id: 'yutang', recipe: 'soup', zh: '豆腐鱼汤', en: 'Milky fish and tofu soup', tpl: ['{f}豆腐汤', '{f} and tofu soup'], cooks: ['niuti', 'siji'],
    fam: ['smallcarp', 'loach', 'perch', 'catfish', 'snakehead', 'tiny', 'reef'], max: 60,
    name: { snakehead: ['黑鱼汤', 'Snakehead soup'] },
    stepsZh: ['姜片煸香', '鱼两面煎黄', '冲一壶滚水', '大火滚到奶白', '豆腐下锅', '撒葱花出锅'],
    stepsEn: ['Ginger fried fragrant', 'Fish seared gold on both sides', 'A kettle of boiling water', 'Hard boil until milky white', 'Tofu in', 'Scallion, and into the bowl'] },
  // ---- 松鼠鳜鱼: head off, deboned, crosshatched, fried open, sweet and sour
  { id: 'songshu', recipe: 'songshu', zh: '松鼠鱼', en: 'Squirrel-cut fish', tpl: ['松鼠{f}', 'Squirrel-cut {f}'], cooks: ['taomilao', 'siji'],
    fam: ['mandarin', 'carp', 'perch', 'bass'], min: 24, max: 70,
    name: { mandarin: ['松鼠鳜鱼', 'Squirrel-cut mandarin fish'], carp: ['糖醋鲤鱼', 'Sweet-and-sour carp'], koi: ['糖醋鲤鱼', 'Sweet-and-sour carp'], goldenkoi: ['糖醋鲤鱼', 'Sweet-and-sour carp'] },
    stepsZh: ['去头，剔出脊骨', '鱼肉剞十字花刀', '拍满生粉', '提尾下油锅，炸到开花', '摆成松鼠形', '浇番茄糖醋汁，撒松仁'],
    stepsEn: ['Head off, the backbone taken out', 'The flesh cut in a deep crosshatch', 'Dusted in starch', 'Held by the tail into the oil until it blooms', 'Set up like a squirrel', 'Sweet-and-sour tomato sauce, pine nuts'] },
  // ---- 香煎: filleted at the pass, skin crisped in butter
  { id: 'xiangjian', recipe: 'taomilao', zh: '香煎鱼排', en: 'Pan-seared fillet', tpl: ['香煎{f}', 'Pan-seared {f}'], cooks: ['taomilao'],
    fam: ['bass', 'trout', 'salmon', 'perch', 'pike', 'reef', 'tuna', 'mackerel', 'catfish', 'mandarin', 'snakehead', 'grasscarp', 'carp'],
    stepsZh: ['沿脊骨片下鱼排', '鱼皮朝下入锅', '压平', '黄油百里香一勺一勺浇', '翻面出锅，摆在石板上'],
    stepsEn: ['Fillet along the spine', 'Skin down in the pan', 'Pressed flat', 'Basted with butter and thyme', 'Turned out on slate'] },
  // ---- 刺身: raw, sliced at the pass on ice
  { id: 'cishen', recipe: 'sashimi', zh: '刺身', en: 'Sashimi', tpl: ['{f}刺身', '{f} sashimi'], cooks: ['taomilao', 'siji'],
    fam: ['tuna', 'salmon', 'trout', 'reef', 'mackerel'], min: 25,
    name: { salmon: ['三文鱼刺身', 'Salmon sashimi'], bluefin: ['蓝鳍金枪鱼刺身', 'Bluefin tuna sashimi'], seabream: ['鲷鱼刺身', 'Sea bream sashimi'], mackerel: ['醋腌鲭鱼刺身', 'Cured mackerel sashimi'], giant: ['巨物刺身拼盘', 'Monster sashimi platter'] },
    stepsZh: ['取一块鱼柳', '柳刃刀一刀到底', '片片斜放', '碎冰萝卜丝紫苏垫底', '山葵、柠檬'],
    stepsEn: ['A block cut from the loin', 'The long knife drawn through in one stroke', 'Slices laid on the slant', 'On shaved ice, daikon and shiso', 'Wasabi and lemon'] },
  // ---- prawns
  { id: 'baizhuo', recipe: 'prawnBoil', zh: '白灼虾', en: 'Poached prawns', cooks: ['siji'], fam: ['prawn'],
    stepsZh: ['剪去虾须虾枪', '牙签挑出虾线', '姜葱滚水', '下虾，一弯一红就捞', '码盘，配豉油碟'],
    stepsEn: ['Snip the feelers and the beak', 'A toothpick draws out the vein', 'Ginger and scallion in the boiling water', 'In: out the moment they curl and turn red', 'Fanned on the plate with a soy dip'] },
  { id: 'jiaoyanxia', recipe: 'prawnFry', zh: '椒盐虾', en: 'Salt-and-pepper prawns', cooks: ['jiahua'], fam: ['prawn'],
    stepsZh: ['剪须挑线', '拍干', '热油炸到壳酥', '蒜末辣椒椒盐翻炒', '出锅装纸'],
    stepsEn: ['Snip and devein', 'Patted dry', 'Fried until the shell is crisp', 'Tossed with garlic, chilli and pepper salt', 'Into the paper boat'] },
  { id: 'youmen', recipe: 'prawnBraise', zh: '油焖大虾', en: 'Oil-braised prawns', cooks: ['niuti'], fam: ['prawn'],
    stepsZh: ['剪须挑线', '葱姜爆锅，下虾煎红', '压出虾脑红油', '料酒糖酱油焖', '大火收汁'],
    stepsEn: ['Snip and devein', 'Scallion and ginger, prawns in until red', 'Press the heads for the red oil', 'Wine, sugar and soy, lid on', 'Reduced on a high flame'] },
  { id: 'xiangjianxia', recipe: 'prawnSear', zh: '黄油香煎虾仁', en: 'Butter-seared prawn', cooks: ['taomilao'], fam: ['prawn'],
    stepsZh: ['剪须', '剥去虾壳，留头留尾', '挑出虾线', '黄油起泡下锅', '百里香，一勺一勺浇', '石板摆盘'],
    stepsEn: ['Snip the feelers', 'Peel the body, head and tail left on', 'Draw out the vein', 'Into foaming butter', 'Thyme, basted by the spoonful', 'Laid on slate'] },
  // ---- crab
  { id: 'qingzhengxie', recipe: 'crabSteam', zh: '清蒸梭子蟹', en: 'Steamed swimming crab', cooks: ['siji', 'niuti'], fam: ['crab'],
    stepsZh: ['刷净', '草绳捆好', '肚皮朝上上笼', '大火蒸十二分钟，蟹壳转红', '姜醋汁'],
    stepsEn: ['Scrubbed clean', 'Tied with straw string', 'Belly up in the steamer', 'Twelve minutes on a hard boil until the shell turns red', 'Ginger and black vinegar'] },
  // ---- squid
  { id: 'tieban', recipe: 'squidGriddle', zh: '铁板鱿鱼', en: 'Griddled squid', cooks: ['jiahua'], fam: ['squid'],
    stepsZh: ['去皮，鱿鱼筒剞花刀', '上铁板，一烫就卷', '刷酱', '撒孜然辣椒面', '剪段穿签'],
    stepsEn: ['Skinned; the body scored in a crosshatch', 'On the griddle: it curls in the heat', 'Brushed with sauce', 'Cumin and chilli', 'Snipped and skewered'] },
  { id: 'baochao', recipe: 'squidWok', zh: '爆炒鱿鱼花', en: 'Wok-fried squid flowers', cooks: ['niuti', 'siji'], fam: ['squid'],
    stepsZh: ['鱿鱼筒剞十字花刀', '切块', '滚水一焯卷成花', '青红椒大火爆炒', '颠锅出锅'],
    stepsEn: ['The body scored in a crosshatch', 'Cut into pieces', 'Blanched: they roll into flowers', 'Stir-fried hard with peppers', 'Tossed and out'] },
  // ---- scallop
  { id: 'shanbei', recipe: 'scallopSteam', zh: '蒜蓉粉丝蒸扇贝', en: 'Scallops with garlic and glass noodles', cooks: ['siji', 'jiahua'], fam: ['scallop'],
    stepsZh: ['撬开扇贝', '剔去裙边内脏', '粉丝垫底，贝肉放回半壳', '蒜蓉铺满', '大火蒸五分钟', '葱花，热油一淋'],
    stepsEn: ['Open the shell', 'Trim away the skirt and gut', 'Glass noodles in the half shell, the scallop back on top', 'Covered in garlic', 'Five minutes over a hard boil', 'Scallion, hot oil poured over'] },
  { id: 'xiangjiandaizi', recipe: 'scallopSear', zh: '香煎带子', en: 'Seared scallops', cooks: ['taomilao'], fam: ['scallop'],
    stepsZh: ['撬开，取出贝柱', '吸干水分', '热锅一面煎到金黄', '黄油浇淋', '回壳摆盘'],
    stepsEn: ['Open, take out the muscle', 'Patted dry', 'Seared gold on one side in a hot pan', 'Basted with butter', 'Back on the shell to serve'] }
];
export const DISH = Object.fromEntries(DISHES.map((d) => [d.id, d]));

/* the family of a catch: by id, else by its look */
export function familyOf(id, look = null) {
  if (FAMILY[id]) return FAMILY[id];
  if (look && LOOK_FAMILY[look]) return LOOK_FAMILY[look];
  return 'smallcarp';
}

/* dishes a kitchen makes from this catch (c: { id, lengthCm }, look optional) */
export function dishesFor(c, cookKey, look = null) {
  const id = c && c.id, len = (c && c.lengthCm) || 0, fam = familyOf(id, look);
  return DISHES.filter((d) => d.cooks.includes(cookKey) && ((d.ids && d.ids.includes(id)) || (d.fam && d.fam.includes(fam)))
    && (!d.min || !len || len >= d.min) && (!d.max || !len || len <= d.max));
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
  const id = c && c.id, fam = familyOf(id, look);
  const n = d.name && d.name[id];
  if (n) return lang === 'zh' ? n[0] : n[1];
  const f = lang === 'zh' ? speciesZh : speciesEn;
  if (d.tpl && f) return d.tpl[lang === 'zh' ? 0 : 1].replace('{f}', lang === 'zh' ? f : f.toLowerCase());
  return lang === 'zh' ? d.zh : d.en;
}
