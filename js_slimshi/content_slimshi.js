/* Game content: species, spots, tackle, ranks, review cards. The engine reads only
   this file for anything a player would call "the game's content", so a different team
   or theme swaps this file and keeps the rest. */

/* ---------- species ----------
   len: total length range in cm. Weight follows W(g) = a * L^b (standard fisheries
   length-weight curve). Quality q (Fida index, 0-100) picks where in the length range a
   catch lands, so weight rises with quality: "重量和质量成正比". */
export const SPECIES = {
  crucian:   { look: 'crucian', zh: '鲫鱼', en: 'Crucian carp', len: [12, 34], a: 0.017, b: 3.05, rarity: 1, power: 0.28, run: 0.35, jump: 0, depth: [0.8, 4], domain: 'math',
               where: { reservoir: 34, ditch: 6, villa: 10, surge: 8 }, bait: { dough: 1.3, worm: 1, corn: 0.8, red: 1.1 }, lure: {} },
  carp:      { look: 'carp', zh: '鲤鱼', en: 'Common carp', len: [35, 85], a: 0.0136, b: 3.04, rarity: 2, power: 0.8, run: 0.7, jump: 0.05, depth: [1, 5], domain: 'code',
               where: { reservoir: 14, villa: 12, surge: 14 }, bait: { corn: 1.4, dough: 1.1, worm: 0.7 }, lure: {} },
  grasscarp: { look: 'grasscarp', zh: '草鱼', en: 'Grass carp', len: [45, 100], a: 0.0105, b: 3.03, rarity: 2, power: 0.9, run: 0.85, jump: 0.05, depth: [1, 4], domain: 'agentic',
               where: { reservoir: 8, surge: 10 }, bait: { corn: 1.2, dough: 0.9 }, lure: {} },
  bream:     { look: 'bream', zh: '鳊鱼', en: 'Wuchang bream', len: [20, 45], a: 0.019, b: 3.0, rarity: 1, power: 0.35, run: 0.3, jump: 0, depth: [1, 5], domain: 'writing',
               where: { reservoir: 10, surge: 6 }, bait: { dough: 1.2, red: 1 }, lure: {} },
  sharpbelly:{ look: 'sharpbelly', zh: '白条', en: 'Sharpbelly', len: [8, 20], a: 0.009, b: 3.0, rarity: 0, power: 0.12, run: 0.4, jump: 0, depth: [0, 1.5], domain: 'chat',
               where: { reservoir: 16, ditch: 14, villa: 4 }, bait: { red: 1.4, dough: 1, worm: 1 }, lure: { spinner: 0.5, minnow: 0.3 } },
  loach:     { look: 'loach', zh: '泥鳅', en: 'Pond loach', len: [10, 22], a: 0.006, b: 3.0, rarity: 0, power: 0.15, run: 0.2, jump: 0, depth: [0.3, 2], domain: 'chat',
               where: { ditch: 18 }, bait: { worm: 1.5, red: 1.2 }, lure: {} },
  tilapia:   { look: 'tilapia', zh: '罗非鱼', en: 'Tilapia', len: [15, 40], a: 0.02, b: 3.0, rarity: 1, power: 0.4, run: 0.4, jump: 0, depth: [0.5, 3], domain: 'math',
               where: { ditch: 12, reservoir: 6 }, bait: { worm: 1.2, dough: 1.1 }, lure: { softbait: 0.4 } },
  bighead:   { look: 'bighead', zh: '鳙鱼', en: 'Bighead carp', len: [50, 110], a: 0.011, b: 3.05, rarity: 2, power: 0.85, run: 0.6, jump: 0, depth: [0.5, 3], domain: 'vision',
               where: { reservoir: 5, surge: 9 }, bait: { dough: 1.3 }, lure: {} },
  bass:      { look: 'bass', zh: '鲈鱼', en: 'Largemouth bass', len: [25, 60], a: 0.0118, b: 3.1, rarity: 2, power: 0.7, run: 0.6, jump: 0.35, depth: [0.3, 4], domain: 'code',
               where: { reservoir: 14, surge: 8, ditch: 2 }, bait: { worm: 0.4 }, lure: { minnow: 1.3, softbait: 1.4, popper: 1.1, spinner: 1.0, vib: 1.0 } },
  culter:    { look: 'culter', zh: '翘嘴', en: 'Topmouth culter', len: [30, 85], a: 0.006, b: 3.05, rarity: 2, power: 0.6, run: 0.9, jump: 0.25, depth: [0, 2.5], domain: 'agentic',
               where: { reservoir: 12, surge: 6 }, bait: {}, lure: { minnow: 1.4, spinner: 1.2, popper: 0.9, vib: 1.1 } },
  mandarin:  { look: 'mandarin', zh: '鳜鱼', en: 'Mandarin fish', len: [20, 50], a: 0.0145, b: 3.05, rarity: 3, power: 0.6, run: 0.5, jump: 0.05, depth: [1, 4], domain: 'code',
               where: { reservoir: 5, villa: 3 }, bait: { worm: 0.3 }, lure: { softbait: 1.5, minnow: 0.8, vib: 0.9 } },
  snakehead: { look: 'snakehead', zh: '黑鱼', en: 'Snakehead', len: [35, 85], a: 0.0075, b: 3.05, rarity: 2, power: 0.85, run: 0.55, jump: 0.15, depth: [0, 1.5], domain: 'agentic',
               where: { ditch: 5, reservoir: 6, surge: 6 }, bait: {}, lure: { popper: 1.6, softbait: 1.0 } },
  koi:       { look: 'koi', zh: '锦鲤', en: 'Koi', len: [30, 75], a: 0.014, b: 3.04, rarity: 3, power: 0.6, run: 0.5, jump: 0, depth: [0.5, 2.5], domain: 'writing',
               where: { villa: 30 }, bait: { dough: 1.3, corn: 1.2 }, lure: {} },
  goldenkoi: { look: 'goldenkoi', zh: '金鳞 Data', en: 'Golden-scale data', len: [45, 90], a: 0.014, b: 3.04, rarity: 4, power: 0.8, run: 0.6, jump: 0, depth: [0.5, 2.5], domain: 'agentic',
               where: { villa: 4 }, bait: { dough: 1.2, corn: 1.2 }, lure: {} },
  blackcarp: { look: 'blackcarp', zh: '青鱼', en: 'Black carp', len: [60, 130], a: 0.0105, b: 3.03, rarity: 3, power: 1.2, run: 0.8, jump: 0, depth: [2, 6], domain: 'agentic',
               where: { surge: 10, reservoir: 2 }, bait: { worm: 1.2, corn: 1.0 }, lure: {} },
  rainbow:   { look: 'rainbow', zh: '虹鳟', en: 'Rainbow trout', len: [25, 70], a: 0.0105, b: 3.05, rarity: 2, power: 0.75, run: 0.95, jump: 0.45, depth: [0.2, 2], domain: 'code',
               where: { stream: 32 }, bait: { worm: 0.6 }, lure: { spinner: 1.1, minnow: 1.0 }, fly: { dry: 1.3, nymph: 1.2, streamer: 0.9 } },
  browntrout:{ look: 'browntrout', zh: '褐鳟', en: 'Brown trout', len: [25, 75], a: 0.0105, b: 3.05, rarity: 3, power: 0.8, run: 0.8, jump: 0.3, depth: [0.3, 2.5], domain: 'agentic',
               where: { stream: 18 }, bait: { worm: 0.5 }, lure: { minnow: 1.2 }, fly: { dry: 1.0, nymph: 1.2, streamer: 1.4 } },
  char:      { look: 'char', zh: '红点鲑', en: 'Char', len: [25, 60], a: 0.01, b: 3.05, rarity: 3, power: 0.7, run: 0.7, jump: 0.1, depth: [0.5, 3], domain: 'math',
               where: { stream: 8, ice: 6 }, bait: { worm: 0.6 }, lure: { minnow: 0.8 }, fly: { nymph: 1.3, dry: 0.8 }, ice: { jig: 1.0 } },
  salmon:    { look: 'salmon', zh: '大西洋鲑', en: 'Atlantic salmon', len: [60, 110], a: 0.0095, b: 3.05, rarity: 4, power: 1.4, run: 1.4, jump: 0.55, depth: [0.5, 3], domain: 'agentic',
               where: { stream: 2.5, coast: 1.5 }, bait: {}, lure: { spinner: 0.8, minnow: 0.8 }, fly: { streamer: 1.2, dry: 0.4 } },
  pike:      { look: 'pike', zh: '白斑狗鱼', en: 'Northern pike', len: [50, 120], a: 0.0045, b: 3.1, rarity: 3, power: 1.0, run: 0.9, jump: 0.2, depth: [0.5, 5], domain: 'code',
               where: { ice: 14, reservoir: 1 }, bait: {}, lure: { minnow: 1.2, softbait: 1.0, spinner: 1.0 }, ice: { jig: 1.1 } },
  perch:     { look: 'perch', zh: '河鲈', en: 'Perch', len: [15, 40], a: 0.0125, b: 3.1, rarity: 1, power: 0.4, run: 0.4, jump: 0, depth: [1, 6], domain: 'math',
               where: { ice: 30, reservoir: 4 }, bait: { worm: 1.2 }, lure: { softbait: 0.9, spinner: 0.8 }, ice: { jig: 1.4 } },
  walleye:   { look: 'walleye', zh: '梭鲈', en: 'Walleye', len: [30, 75], a: 0.008, b: 3.1, rarity: 2, power: 0.7, run: 0.5, jump: 0, depth: [2, 8], domain: 'vision',
               where: { ice: 18 }, bait: {}, lure: { softbait: 1.1 }, ice: { jig: 1.2 } },
  burbot:    { look: 'burbot', zh: '江鳕', en: 'Burbot', len: [30, 80], a: 0.006, b: 3.1, rarity: 2, power: 0.6, run: 0.3, jump: 0, depth: [4, 10], domain: 'writing',
               where: { ice: 9 }, bait: {}, lure: {}, ice: { jig: 1.0 } },
  catfish:   { look: 'catfish', zh: '鲶鱼', en: 'Catfish', len: [40, 120], a: 0.0065, b: 3.1, rarity: 2, power: 1.0, run: 0.5, jump: 0, depth: [1.5, 6], domain: 'agentic',
               where: { reservoir: 4, ditch: 3, surge: 6 }, bait: { worm: 1.3, dough: 0.9 }, lure: { softbait: 0.6 } },
  mackerel:  { look: 'mackerel', zh: '鲭鱼', en: 'Mackerel', len: [25, 45], a: 0.0055, b: 3.2, rarity: 1, power: 0.6, run: 1.1, jump: 0, depth: [1, 20], domain: 'chat',
               where: { coast: 30, harbor: 8 }, bait: {}, lure: { jig: 1.2, minnow: 1.0, spinner: 1.0 } },
  yellowtail:{ look: 'yellowtail', zh: '黄条鰤', en: 'Yellowtail amberjack', len: [60, 130], a: 0.012, b: 3.0, rarity: 3, power: 1.6, run: 1.4, jump: 0, depth: [3, 40], domain: 'agentic',
               where: { coast: 8, harbor: 3 }, bait: {}, lure: { jig: 1.2, minnow: 1.0 } },
  giant:     { look: 'giant', zh: '百斤巨物', en: 'The 50 kg monster', len: [150, 175], a: 0.0105, b: 3.03, rarity: 5, power: 2.0, run: 1.0, jump: 0, depth: [3, 7], domain: 'agentic',
               where: { surge: 1.4 }, bait: { corn: 1, worm: 1, dough: 1 }, lure: { softbait: 0.6 }, boss: true },
  seabass:   { look: 'seabass', zh: '海鲈', en: 'Sea bass', len: [35, 85], a: 0.0095, b: 3.05, rarity: 2, power: 0.8, run: 0.7, jump: 0.2, depth: [2, 20], domain: 'code',
               where: { harbor: 20, coast: 22 }, bait: {}, lure: { jig: 1.0, minnow: 1.2, softbait: 1.0 } },
  seabream:  { look: 'seabream', zh: '真鲷', en: 'Red sea bream', len: [25, 70], a: 0.017, b: 3.0, rarity: 2, power: 0.75, run: 0.6, jump: 0, depth: [15, 60], domain: 'math',
               where: { harbor: 22 }, bait: {}, lure: { jig: 1.3 } },
  grouper:   { look: 'grouper', zh: '石斑', en: 'Grouper', len: [30, 90], a: 0.012, b: 3.05, rarity: 3, power: 1.1, run: 0.4, jump: 0, depth: [20, 70], domain: 'vision',
               where: { harbor: 12, coast: 5 }, bait: {}, lure: { jig: 1.2, softbait: 0.8 } },
  skipjack:  { look: 'skipjack', zh: '鲣鱼', en: 'Skipjack tuna', len: [40, 80], a: 0.0105, b: 3.13, rarity: 2, power: 1.1, run: 1.2, jump: 0, depth: [5, 40], domain: 'chat',
               where: { harbor: 16 }, bait: {}, lure: { jig: 1.2 } },
  hairtail:  { look: 'hairtail', zh: '带鱼', en: 'Hairtail', len: [60, 120], a: 0.0012, b: 3.0, rarity: 1, power: 0.45, run: 0.4, jump: 0, depth: [30, 80], domain: 'writing',
               where: { harbor: 14 }, bait: {}, lure: { jig: 1.3 } },
  bluefin:   { look: 'bluefin', zh: '蓝鳍金枪', en: 'Bluefin tuna', len: [120, 250], a: 0.0193, b: 3.0, rarity: 4, power: 2.4, run: 1.6, jump: 0, depth: [20, 90], domain: 'agentic',
               where: { harbor: 2.5 }, bait: {}, lure: { jig: 1.0 } },
  marlin:    { look: 'marlin', zh: '旗鱼', en: 'Sailfish', len: [180, 300], a: 0.004, b: 3.1, rarity: 4, power: 2.2, run: 1.8, jump: 0.6, depth: [5, 40], domain: 'agentic',
               where: { harbor: 1.5, coast: 0.4 }, bait: {}, lure: { jig: 0.8, minnow: 1.0 } },
  // small fish that are mostly caught to be bait (see BAITFISH): a tiny hook or a sabiki takes them
  topmouth:  { look: 'topmouth', zh: '麦穗', en: 'Topmouth gudgeon', len: [5, 11], a: 0.011, b: 3.05, rarity: 0, power: 0.08, run: 0.35, jump: 0, depth: [0, 1.8], domain: 'chat',
               where: { ditch: 10, reservoir: 8, surge: 3, villa: 2 }, bait: { red: 1.5, dough: 1.0, worm: 0.6 }, lure: {} },
  sardine:   { look: 'sardine', zh: '沙丁鱼', en: 'Sardine', len: [12, 24], a: 0.0085, b: 3.1, rarity: 0, power: 0.12, run: 0.6, jump: 0, depth: [0, 25], domain: 'chat',
               where: { coast: 10, harbor: 7 }, bait: {}, lure: { jig: 0.3, minnow: 0.25, spinner: 0.3 } },
  horsemackerel: { look: 'horsemackerel', zh: '竹荚鱼', en: 'Horse mackerel', len: [15, 40], a: 0.0095, b: 3.05, rarity: 1, power: 0.35, run: 0.8, jump: 0, depth: [2, 40], domain: 'chat',
               where: { harbor: 8, coast: 8 }, bait: {}, lure: { jig: 0.8, minnow: 0.6, spinner: 0.5 } },
  // seafood. Prawns and crabs feed on the bottom and want a small hook with worm or bloodworm;
  // squid hunt at night under the lights and grab a jig; scallops are not caught on a line at all:
  // they come from the market (market: price for one)
  prawn:     { look: 'shrimp', zh: '虾', en: 'Prawn', len: [5, 16], a: 0.0095, b: 3.0, rarity: 0, power: 0.05, run: 0.5, jump: 0, depth: [0.5, 30], domain: 'chat',
               where: { ditch: 5, reservoir: 5, harbor: 5, coast: 5 }, bait: { red: 1.4, worm: 1.2, dough: 0.4 }, lure: { softbait: 0.3 }, seafood: true },
  crab:      { look: 'crab', zh: '梭子蟹', en: 'Swimming crab', len: [8, 20], a: 0.075, b: 3.0, rarity: 1, power: 0.3, run: 0.15, jump: 0, depth: [1, 40], domain: 'vision',
               where: { coast: 6, harbor: 4 }, bait: { worm: 1.0 }, lure: { softbait: 0.7, jig: 0.2 }, seafood: true },
  squid:     { look: 'squid', zh: '鱿鱼', en: 'Squid', len: [18, 50], a: 0.0096, b: 3.0, rarity: 2, power: 0.35, run: 0.7, jump: 0, depth: [0, 30], domain: 'writing',
               where: { harbor: 7, coast: 4 }, bait: {}, lure: { jig: 1.0, minnow: 0.6, softbait: 0.5 }, night: true, seafood: true },
  scallop:   { look: 'scallop', zh: '扇贝', en: 'Scallop', len: [7, 15], a: 0.08, b: 3.0, rarity: 1, power: 0.02, run: 0, jump: 0, depth: [5, 40], domain: 'math',
               where: {}, bait: {}, lure: {}, seafood: true, market: 600 }
};

/* 市场: what the fishmonger sells by the piece. Scallops are the one thing here that cannot be
   caught on a line at all — they are dredged — so the market is how they reach the fish log.
   A market purchase counts as a catch of one, of the smallest size, for the log only; it cannot
   be sold on for profit. */
export const MARKET = [
  { id: 'prawn', zh: '活虾 · 三两', en: 'Live prawns, 150 g', price: 120, n: 6, asBait: true },
  { id: 'crab', zh: '梭子蟹 · 一只', en: 'One swimming crab', price: 380, n: 1 },
  { id: 'squid', zh: '鱿鱼 · 两条', en: 'Two squid', price: 260, n: 2 },
  { id: 'scallop', zh: '扇贝 · 一打', en: 'A dozen scallops', price: 600, n: 12 }
];

/* 饵鱼: what each live bait brings in. eats: species → how strongly it goes for this bait (fish
   that do not hunt ignore a live fish). water: where it can be fished (fresh = 台钓 with the bait
   on the hook, sea = the boat's live-bait rig). maxCm: the largest that still works as bait.
   price/pack: a bag from the bait shop. */
export const BAITFISH = {
  topmouth:      { water: 'fresh', maxCm: 11, price: 150, pack: 6, eats: { culter: 2.6, bass: 2.0, mandarin: 1.8, perch: 1.4, snakehead: 0.8 } },
  sharpbelly:    { water: 'fresh', maxCm: 16, price: 200, pack: 6, eats: { culter: 2.4, mandarin: 2.0, pike: 1.8, bass: 1.4, catfish: 0.6 } },
  loach:         { water: 'fresh', maxCm: 22, price: 300, pack: 6, eats: { snakehead: 2.6, catfish: 2.4, mandarin: 1.0, blackcarp: 0.5 } },
  crucian:       { water: 'fresh', maxCm: 18, price: 350, pack: 4, eats: { pike: 2.2, snakehead: 1.8, catfish: 1.6, bass: 1.0, giant: 0.6 } },
  prawn:         { water: 'both', maxCm: 16, price: 400, pack: 8, eats: { bass: 1.8, mandarin: 1.4, perch: 1.2, seabass: 2.4, seabream: 2.0, grouper: 1.6 } },
  sardine:       { water: 'sea', maxCm: 24, price: 500, pack: 6, eats: { skipjack: 2.4, mackerel: 2.0, hairtail: 1.8, seabass: 1.2, yellowtail: 1.0 } },
  horsemackerel: { water: 'sea', maxCm: 30, price: 700, pack: 4, eats: { yellowtail: 2.6, grouper: 2.0, seabream: 1.6, bluefin: 1.2, marlin: 1.0 } },
  mackerel:      { water: 'sea', maxCm: 38, price: 900, pack: 3, eats: { bluefin: 2.4, marlin: 2.0, yellowtail: 1.8, grouper: 1.2 } }
};

/* 竿: the rod series per method, by action. k is the power factor the fight uses; price is what
   the shop asks for a new one (a rod lost to a fish or snapped has to be bought again). */
export const ROD_POWERS = {
  tai: [{ id: 'p19', zh: '19调 软', en: '19 action, soft', k: 0.62, price: 600 }, { id: 'p28', zh: '28调 中', en: '28 action, medium', k: 0.8, price: 800 }, { id: 'p37', zh: '37调 硬', en: '37 action, stiff', k: 1.0, price: 1200 }],
  lure: [{ id: 'UL', zh: 'UL 超软', en: 'UL', k: 0.8, price: 500 }, { id: 'L', zh: 'L 软', en: 'L', k: 1.0, price: 600 }, { id: 'ML', zh: 'ML 中软', en: 'ML', k: 1.3, price: 800 },
    { id: 'M', zh: 'M 中', en: 'M', k: 1.6, price: 1000 }, { id: 'MH', zh: 'MH 中硬', en: 'MH', k: 2.0, price: 1500 }, { id: 'H', zh: 'H 硬', en: 'H', k: 2.5, price: 2200 }],
  sea: [{ id: 'M', zh: 'M 中', en: 'M', k: 2.0, price: 3000 }, { id: 'H', zh: 'H 硬', en: 'H', k: 2.6, price: 4500 }, { id: 'XH', zh: 'XH 超硬', en: 'XH', k: 3.4, price: 8000 }],
  fly: [{ id: 'w3', zh: '3 号竿 轻', en: '#3 light', k: 0.7, price: 1500 }, { id: 'w5', zh: '5 号竿', en: '#5', k: 1.0, price: 1800 }, { id: 'w8', zh: '8 号竿 重', en: '#8 heavy', k: 1.5, price: 2600 }],
  ice: [{ id: 'UL', zh: 'UL 超软', en: 'UL', k: 0.55, price: 300 }, { id: 'L', zh: 'L 软', en: 'L', k: 0.75, price: 400 }, { id: 'M', zh: 'M 中', en: 'M', k: 1.0, price: 500 }]
};
/* the action that matches a rod of this stiffness (the swim's standard rod is one of these) */
export function rodPowerNear(mode, stiffness) {
  const list = ROD_POWERS[mode];
  if (!list) return null;
  if (stiffness == null) return list[Math.floor(list.length / 2)];
  return list.reduce((best, x) => (Math.abs(x.k - stiffness) < Math.abs(best.k - stiffness) ? x : best), list[0]);
}

/* Not fish. Reels in like a weight, scores like nothing. */
export const JUNK = {
  rag:    { zh: '抹布', en: 'Rag', kind: 'rag', where: { ditch: 14, reservoir: 1 } },
  sock:   { zh: '臭袜子', en: 'Old sock', kind: 'sock', where: { ditch: 14, reservoir: 0.8 } },
  bag:    { zh: '塑料袋', en: 'Plastic bag', kind: 'bag', where: { ditch: 12, reservoir: 1.2, harbor: 0.8 } },
  slipper:{ zh: '人字拖', en: 'Flip-flop', kind: 'slipper', where: { ditch: 8, harbor: 0.5 } },
  can:    { zh: '易拉罐', en: 'Drink can', kind: 'can', where: { ditch: 10, reservoir: 0.6 } },
  bones:  { zh: '一副鱼骨', en: 'A fish skeleton', kind: 'bones', where: { ditch: 4, surge: 1 } }
};

/* Rare events. */
export const SPECIALS = {
  shiba:  { zh: '旺柴', en: 'Shiba', fakeZh: '疑似 蓝鳍金枪', fakeEn: 'Looks like a bluefin tuna', where: { harbor: 0.8 } },
  lurker: { zh: '潜伏者', en: 'The lurker', where: { surge: 0.9, reservoir: 0.25 } }
};

export const RARITY = [
  { zh: '杂鱼', en: 'Common', color: '#b7bfb9' },
  { zh: '普通', en: 'Plain', color: '#dfe6e1' },
  { zh: '优质', en: 'Good', color: '#7fd0a0' },
  { zh: '稀有', en: 'Rare', color: '#79b4f2' },
  { zh: '史诗', en: 'Epic', color: '#c792f0' },
  { zh: '传说', en: 'Legend', color: '#f2c060' }
];

/* ---------- spots ---------- */
export const SPOTS = [
  { id: 'ditch', zh: '路边臭水沟', en: 'Roadside ditch', modes: ['tai', 'lure'], lock: null, quality: [5, 45], junk: 0.55,
    noteZh: '谁都能来。钓上来的多半是抹布和袜子。', noteEn: 'Open to everyone. Mostly rags and socks.', time: 'dusk', weather: 'cloudy', map: [18, 70] },
  { id: 'reservoir', zh: '野水库', en: 'Wild reservoir', modes: ['tai', 'lure'], lock: null, quality: [20, 85], junk: 0.04,
    noteZh: '晨雾、芦苇、荷叶。台钓和路亚都行。', noteEn: 'Morning mist, reeds and lily pads. Float or lure.', time: 'dawn', weather: 'mist', map: [40, 46] },
  { id: 'villa', zh: '聚源山庄', en: 'Juyuan Villa', modes: ['tai'], lock: { type: 'pass' }, quality: [55, 100], junk: 0,
    noteZh: '黄金钓位，秘密代号 D0。锦鲤和金鳞 Data。', noteEn: 'The golden swim, code name D0. Koi and golden-scale data.', time: 'golden', weather: 'clear', map: [64, 28] },
  { id: 'surge', zh: 'Surge 鱼塘', en: 'Surge pond', modes: ['tai', 'lure'], lock: { type: 'buy', price: 50000000 }, quality: [40, 100], junk: 0.02,
    noteZh: '百斤巨物在这里。私人鱼塘，五千万买断。', noteEn: 'Home of the 50 kg monster. Private; 50 million to buy.', time: 'morning', weather: 'cloudy', map: [80, 56] },
  { id: 'harbor', zh: '远海', en: 'Open sea', modes: ['sea'], lock: { type: 'rank', rank: 1 }, quality: [30, 100], junk: 0.02,
    noteZh: '连接所有海外数据。坐船出港，铁板钓。', noteEn: 'Where the overseas data lives. Boat out, vertical jigging.', time: 'morning', weather: 'clear', map: [86, 18] },
  { id: 'stream', zh: '山溪', en: 'Mountain stream', modes: ['fly', 'lure'], lock: { type: 'rank', rank: 1 }, quality: [30, 95], junk: 0.01,
    noteZh: '冷水急流，鳟鱼在石头后面等虫子。飞蝇钓：甩线、放漂、补线。', noteEn: 'Cold fast water; trout wait behind rocks for insects. Fly fishing: cast, drift, mend.', time: 'morning', weather: 'clear', map: [32, 14] },
  { id: 'ice', zh: '冰湖', en: 'Frozen lake', modes: ['ice'], lock: { type: 'rank', rank: 2 }, quality: [30, 95], junk: 0.01,
    noteZh: '零下十五度。打冰洞、抖竿、看声呐，旁边的旗子一竖就是大鱼。', noteEn: 'Minus fifteen. Drill a hole, jig, watch the flasher; when the tip-up flag pops, run.', time: 'morning', weather: 'cloudy', map: [44, 8.8] },
  { id: 'coast', zh: '礁石海岸', en: 'Rocky coast', modes: ['lure'], lock: { type: 'rank', rank: 1 }, quality: [25, 95], junk: 0.03,
    noteZh: '站在礁石上往浪里抛。鲭鱼成群，海鲈躲在白浪下面，运气好有黄条鰤。小心浪。', noteEn: 'Cast into the surf from the rocks. Mackerel in schools, sea bass under the white water, yellowtail if you are lucky. Mind the waves.', time: 'golden', weather: 'clear', map: [64, 12] },
  { id: 'neighbor', zh: '别人家的鱼塘', en: "Someone else's pond", modes: ['raid'], lock: { type: 'pass' }, quality: [35, 92], junk: 0,
    noteZh: 'D0 专属。看准一条用抄网偷走，或者拿雷管炸。炸死的鱼已经死了，抄上来也不能入库，还会招来塘主。', noteEn: 'D0 only. Net one fish and walk off, or blast the pond. What the blast kills floats up dead: you can net it, but it cannot go in the log, and the noise brings the owner.', time: 'noon', weather: 'clear', map: [20, 28] }
];

export const OWNERS = [
  { zh: 'T3 的鱼塘', en: "T3's pond" }, { zh: 'E2 的鱼塘', en: "E2's pond" }, { zh: '隔壁老王的鱼塘', en: "Old Wang's pond" }
];

export const MODES = {
  tai:  { zh: '台钓', en: 'Float (台钓)' },
  lure: { zh: '路亚', en: 'Lure' },
  sea:  { zh: '海钓', en: 'Sea jigging' },
  raid: { zh: '偷鱼', en: 'Steal' },
  fly: { zh: '飞蝇钓', en: 'Fly fishing' },
  ice: { zh: '冰钓', en: 'Ice fishing' }
};

export const FLIES = [
  { id: 'dry', zh: '干蝇', en: 'Dry fly', price: 0 },
  { id: 'nymph', zh: '若虫', en: 'Nymph', price: 900 },
  { id: 'streamer', zh: '飘带', en: 'Streamer', price: 1600 }
];

/* ---------- tackle ----------
   The line is the QC skill. Thicker line holds bigger fish; fish feel it and bite less. */
export const LINES = [
  { id: 'l06', zh: '0.6号 · 摸鱼版 skill', en: '0.6 · slacker skill', breakKg: 2.2, stealth: 1.22, price: 0 },
  { id: 'l10', zh: '1.0号', en: '1.0', breakKg: 4.5, stealth: 1.06, price: 800 },
  { id: 'l20', zh: '2.0号', en: '2.0', breakKg: 9, stealth: 0.9, price: 3000 },
  { id: 'l40', zh: '4.0号', en: '4.0', breakKg: 20, stealth: 0.72, price: 12000 },
  { id: 'l80', zh: '8.0号', en: '8.0', breakKg: 45, stealth: 0.5, price: 40000 },
  { id: 'l200', zh: '20号 · Opus 标准', en: '20 · Opus standard', breakKg: 260, stealth: 0.32, price: 200000 }
];

export const BAITS = [
  { id: 'dough', zh: '腥香商品饵', en: 'Groundbait dough', price: 0 },
  { id: 'worm', zh: '蚯蚓', en: 'Worm', price: 0 },
  { id: 'corn', zh: '玉米', en: 'Sweetcorn', price: 200 },
  { id: 'red', zh: '红虫', en: 'Bloodworm', price: 600 }
];

export const LURES = [
  // g = the lure's real weight, which is what decides whether a baitcaster can cast it cleanly
  { id: 'minnow', zh: '米诺', en: 'Minnow', price: 0, action: 'twitch', depth: 1.2, sink: -0.05, g: 7 },
  { id: 'softbait', zh: '软虫', en: 'Soft plastic', price: 0, action: 'hop', depth: 3, sink: 0.35, g: 5 },
  { id: 'popper', zh: '波爬', en: 'Popper', price: 1200, action: 'pop', depth: 0, sink: -1, g: 9 },
  { id: 'spinner', zh: '亮片复合', en: 'Spinnerbait', price: 1800, action: 'steady', depth: 1.6, sink: 0.25, g: 12 },
  { id: 'vib', zh: 'VIB', en: 'Lipless crank', price: 2500, action: 'steady', depth: 2.2, sink: 0.5, g: 14 },
  { id: 'jig', zh: '铁板', en: 'Metal jig', price: 0, action: 'jig', depth: 80, sink: 2.4, sea: true, g: 40 }
];

export const RANKS = [
  { zh: '青铜钓位', en: 'Bronze swim', xp: 0 },
  { zh: '白银钓位', en: 'Silver swim', xp: 400 },
  { zh: '黄金钓位', en: 'Gold swim', xp: 1500 },
  { zh: '铂金钓位', en: 'Platinum swim', xp: 4000 },
  { zh: '钻石钓位', en: 'Diamond swim', xp: 9000 },
  { zh: '大师位', en: 'Master swim', xp: 18000 }
];

export const IDENTITIES = [
  { id: 'D0', zh: 'D0', en: 'D0', color: '#d9b25a', pass: true,
    noteZh: '秘密代号。直接拿到聚源山庄通行证，还能进别人家的鱼塘。', noteEn: 'Secret code name. Gets the villa pass at once and may enter other ponds.' },
  { id: 'T3', zh: 'T3', en: 'T3', color: '#7fb8d8', pass: false,
    noteZh: '质检方。公共钓位全开，开局多带 5 袋窝料。', noteEn: 'The QC side. Public swims open, 5 extra chum bags to start.' },
  { id: 'E2', zh: 'E2', en: 'E2', color: '#9fd0a0', pass: false,
    noteZh: '公共钓位全开，开局多一卷 skill v5 鱼线，海钓用。', noteEn: 'Public swims open, starts with a skill v5 line for the sea.' },
  { id: 'guest', zh: '访客', en: 'Guest', color: '#c8c8c8', pass: false,
    noteZh: '从臭水沟和野水库开始。升到大师位拿 D0 通行证。', noteEn: 'Starts at the ditch and the reservoir. Reach Master to get the D0 pass.' }
];

export const TOPUPS = [
  { yuan: 6, coins: 60000 }, { yuan: 30, coins: 320000 }, { yuan: 128, coins: 1400000 }, { yuan: 648, coins: 7500000 }
];

export const ACHIEVEMENTS = [
  { id: 'first', zh: '第一条 data', en: 'First data', how: (s) => s.catches >= 1 },
  { id: 'heipiao', zh: '黑漂提竿', en: 'Struck on the sink', how: (s) => s.heipiao >= 1 },
  { id: 'junk', zh: '钓到一只袜子', en: 'Caught a sock', how: (s) => s.junk >= 1 },
  { id: 'reviewer', zh: '质检上瘾', en: 'Hooked on review', how: (s) => s.reviews >= 30 },
  { id: 'boom', zh: '炸鱼佬', en: 'Blast fisher', how: (s) => s.blasts >= 1 },
  { id: 'shiba', zh: '以为是蓝鳍金枪', en: 'Thought it was a bluefin', how: (s) => s.shiba >= 1 },
  { id: 'giant', zh: '百斤巨物', en: 'The 50 kg monster', how: (s) => s.giant >= 1 },
  { id: 'lurker', zh: '见过潜伏者', en: 'Met the lurker', how: (s) => s.lurker >= 1 },
  { id: 'master', zh: '大师位', en: 'Master swim', how: (s) => s.rank >= 5 },
  { id: 'rich', zh: '买下 Surge 的鱼塘', en: 'Bought the Surge pond', how: (s) => s.boughtSurge >= 1 },
  { id: 'slacker', zh: '摸鱼的摸不到鱼', en: 'Slackers catch nothing', how: (s) => s.coldBlanks >= 3 },
  { id: 'aquarium', zh: '水族馆开张', en: 'Aquarium open', how: (s) => s.kept >= 5 },
  { id: 'fly', zh: '一条起水的鳟鱼', en: 'A trout on a dry fly', how: (s) => (s.m_fly || 0) >= 1 },
  { id: 'ice', zh: '冰洞里拎上来', en: 'Through the ice', how: (s) => (s.m_ice || 0) >= 1 },
  { id: 'flag', zh: '旗子竖了', en: 'Flag up', how: (s) => (s.tipups || 0) >= 1 },
  { id: 'surf', zh: '浪里的海鲈', en: 'Bass in the surf', how: (s) => (s.at_coast || 0) >= 1 },
  { id: 'champ', zh: '钓赛冠军', en: 'Tournament winner', how: (s) => (s.tourWins || 0) >= 1 },
  { id: 'storm', zh: '雷雨里中鱼', en: 'Caught in a storm', how: (s) => (s.storm || 0) >= 1 },
  { id: 'photo', zh: '拍一张好照片', en: 'Nice shot', how: (s) => (s.photos || 0) >= 1 },
  { id: 'allwater', zh: '走遍所有水', en: 'Every kind of water', how: (s) => ['at_ditch', 'at_reservoir', 'at_stream', 'at_ice', 'at_coast', 'at_harbor'].every((k) => (s[k] || 0) >= 1) }
];

/* ---------- review cards ----------
   Each card is one data item to pass or send back. Written as a reviewer would see it.
   verdict: 'pass' keeps it, 'fail' sends it back. */
export const REVIEWS = [
  { d: 'code', v: 'fail',
    zh: { t: '求列表最大值', b: '指令：返回列表中的最大数。\n参考解：return sorted(xs)[0]', r: 'sorted 是升序，[0] 拿到的是最小值。' },
    en: { t: 'Max of a list', b: 'Task: return the largest number in the list.\nReference: return sorted(xs)[0]', r: 'sorted is ascending, so [0] is the smallest.' } },
  { d: 'code', v: 'fail',
    zh: { t: '输出 JSON', b: '要求：输出符合 schema 的 JSON。\nverifier：assert len(output) > 0', r: 'verifier 只看非空，乱写也能过：假阳性。' },
    en: { t: 'Emit JSON', b: 'Ask: output JSON that matches the schema.\nVerifier: assert len(output) > 0', r: 'The verifier only checks for non-empty output, so anything passes.' } },
  { d: 'math', v: 'pass',
    zh: { t: '等差求和', b: '题目：1 + 2 + … + 100 = ?\n参考答案：5050', r: '答案正确，题意清楚。' },
    en: { t: 'Arithmetic sum', b: 'Q: 1 + 2 + … + 100 = ?\nAnswer: 5050', r: 'Correct and clearly stated.' } },
  { d: 'agentic', v: 'fail',
    zh: { t: '查最新股价', b: '指令：告诉我某股票的最新收盘价。\n环境：无联网工具，无日期。', r: '答案随时间变化，环境里也拿不到，无法复现。' },
    en: { t: 'Latest stock price', b: 'Task: give the latest closing price.\nEnv: no network tool, no date.', r: 'The answer changes over time and the env cannot reach it.' } },
  { d: 'code', v: 'fail',
    zh: { t: '参考解偷看答案', b: '参考解第 3 行：\nexpected = json.load(open("/tests/expected.json"))', r: '解法直接读测试答案，奖励可以被钻空子。' },
    en: { t: 'Solution reads the answers', b: 'Reference, line 3:\nexpected = json.load(open("/tests/expected.json"))', r: 'The solution reads the expected output: reward hacking.' } },
  { d: 'writing', v: 'pass',
    zh: { t: '中译英', b: '原文：今天下雨，记得带伞。\n参考：It is raining today, so remember your umbrella.', r: '翻译准确自然。' },
    en: { t: 'Translate to English', b: 'Source: 今天下雨，记得带伞。\nRef: It is raining today, so remember your umbrella.', r: 'Accurate and natural.' } },
  { d: 'agentic', v: 'fail',
    zh: { t: '测试时装依赖', b: 'test.sh 第一行：pip install -U requests', r: '测试阶段联网装最新版，结果会随版本漂移。' },
    en: { t: 'Installs at test time', b: 'test.sh, line 1: pip install -U requests', r: 'Pulls the latest version at test time; results drift.' } },
  { d: 'code', v: 'fail',
    zh: { t: '只测函数存在', b: 'def test_solution():\n    assert hasattr(mod, "solve")', r: '只检查函数名，没检查行为。' },
    en: { t: 'Only checks the name', b: 'def test_solution():\n    assert hasattr(mod, "solve")', r: 'Checks that the function exists, not what it does.' } },
  { d: 'chat', v: 'pass',
    zh: { t: '常识问答', b: '问：法国首都是哪里？\nrubric：回答包含“巴黎”', r: 'rubric 与问题对得上，够用。' },
    en: { t: 'General knowledge', b: 'Q: What is the capital of France?\nRubric: answer mentions Paris', r: 'The rubric matches the question.' } },
  { d: 'agentic', v: 'fail',
    zh: { t: '整理文件', b: '指令：把这个目录整理好。\n没有给出整理标准。', r: '“整理好”没有判定标准，评分没法客观。' },
    en: { t: 'Tidy the folder', b: 'Task: tidy up this directory.\nNo criteria given.', r: '"Tidy" has no criteria, so grading cannot be objective.' } },
  { d: 'code', v: 'pass',
    zh: { t: '固定版本的环境', b: 'Dockerfile 锁定 python:3.11.6 与依赖版本\n测试 12 条，跑 5 次全部一致', r: '环境可复现，结果稳定。' },
    en: { t: 'Pinned environment', b: 'Dockerfile pins python:3.11.6 and deps\n12 tests, identical over 5 runs', r: 'Reproducible and stable.' } },
  { d: 'writing', v: 'fail',
    zh: { t: '评审温度太高', b: 'judge：temperature=1.0，只采样 1 次\n同一回答两次打分：0.9 / 0.3', r: '评分不稳定，同一答案分数差很多。' },
    en: { t: 'Hot judge', b: 'Judge: temperature=1.0, one sample\nSame answer scored 0.9 then 0.3', r: 'Unstable grading.' } },
  { d: 'math', v: 'fail',
    zh: { t: '答案本身错了', b: '题目：海平面上水的沸点是多少摄氏度？\n参考答案：90', r: '应为 100°C，参考答案错误。' },
    en: { t: 'Wrong key', b: 'Q: Boiling point of water at sea level in °C?\nAnswer: 90', r: 'It is 100 °C; the key is wrong.' } },
  { d: 'math', v: 'fail',
    zh: { t: '公开题原样照搬', b: '题干与某公开 benchmark 第 214 题逐字相同', r: '可能已进训练数据，有污染风险。' },
    en: { t: 'Copied from a benchmark', b: 'Prompt matches item 214 of a public benchmark word for word', r: 'Likely contaminated.' } },
  { d: 'code', v: 'pass',
    zh: { t: '边界都测了', b: '测试覆盖：空列表、负数、重复值、10^6 长度\n参考解全部通过', r: '覆盖到位，参考解正确。' },
    en: { t: 'Edge cases covered', b: 'Tests: empty list, negatives, duplicates, 10^6 items\nReference passes all', r: 'Good coverage, correct reference.' } },
  { d: 'code', v: 'fail',
    zh: { t: '浮点直接比较', b: 'assert result == 0.3  # result = 0.1 + 0.2', r: '浮点误差会让正确答案判错，应允许误差。' },
    en: { t: 'Float equality', b: 'assert result == 0.3  # result = 0.1 + 0.2', r: 'Rounding makes correct answers fail; use a tolerance.' } },
  { d: 'writing', v: 'pass',
    zh: { t: 'rubric 权重合理', b: '5 条评分项，都可客观判断\n“事实正确”占 40，“格式”占 10', r: '条目客观，权重和价值一致。' },
    en: { t: 'Sound weights', b: '5 objective items\n"Facts correct" 40, "format" 10', r: 'Objective items, weights match value.' } },
  { d: 'writing', v: 'fail',
    zh: { t: '格式比内容重要？', b: 'rubric：“排版美观”占 40 分\n“结论正确”占 10 分', r: '权重和真实价值不符。' },
    en: { t: 'Format over facts', b: 'Rubric: "looks nice" 40 pts\n"conclusion correct" 10 pts', r: 'Weights do not match real value.' } },
  { d: 'code', v: 'fail',
    zh: { t: '语言不一致', b: '指令：用 Python 实现。\n参考解：public class Solution { … }', r: '参考解是 Java，和要求不符。' },
    en: { t: 'Wrong language', b: 'Task: implement in Python.\nReference: public class Solution { … }', r: 'The reference is Java.' } },
  { d: 'agentic', v: 'fail',
    zh: { t: '超时设得太短', b: '任务需要下载 2 GB 模型\ntimeout = 2s', r: '时限内不可能完成，好答案也会被判失败。' },
    en: { t: 'Timeout too short', b: 'Task downloads a 2 GB model\ntimeout = 2s', r: 'Cannot finish in time; good answers fail.' } },
  { d: 'agentic', v: 'pass',
    zh: { t: '多步工具任务', b: '目标：查询订单并退款\n检查：数据库里该订单状态变为 refunded', r: '检查的是最终状态，不依赖过程写法。' },
    en: { t: 'Multi-step tool task', b: 'Goal: find the order and refund it\nCheck: order status becomes refunded', r: 'Checks the end state, not the path.' } },
  { d: 'vision', v: 'fail',
    zh: { t: '图片对不上', b: '问：图中有几只猫？\n附件：一张狗的照片', r: '题目和附件不一致。' },
    en: { t: 'Wrong image', b: 'Q: How many cats are in the picture?\nAttachment: a photo of a dog', r: 'Question and attachment do not match.' } },
  { d: 'vision', v: 'pass',
    zh: { t: '读表格', b: '问：表中 2023 年营收是多少？\n参考：1.2 亿（表格第 3 行）', r: '答案能在图里找到，出处清楚。' },
    en: { t: 'Read a table', b: 'Q: What was 2023 revenue?\nRef: 120 million (row 3)', r: 'Answer is in the image, source cited.' } },
  { d: 'chat', v: 'fail',
    zh: { t: '多个正确答案', b: '问：推荐一本好书。\n参考答案：《百年孤独》（只认这一本）', r: '开放问题只认一个答案，会误杀好回答。' },
    en: { t: 'Many right answers', b: 'Q: Recommend a good book.\nKey: only accepts one title', r: 'Open question with a single accepted answer.' } },
  { d: 'math', v: 'pass',
    zh: { t: '带单位的答案', b: '问：3 小时走 12 公里，速度？\n参考：4 km/h；verifier 接受 4 或 4.0', r: '答案与容错都合理。' },
    en: { t: 'Units handled', b: 'Q: 12 km in 3 h, speed?\nRef: 4 km/h; verifier accepts 4 or 4.0', r: 'Correct, with sensible tolerance.' } },
  { d: 'agentic', v: 'fail',
    zh: { t: '测试里有随机', b: 'random.shuffle(cases)  # 未设种子\n10 次运行有 3 次失败', r: '结果不稳定，奖励会抖。' },
    en: { t: 'Unseeded randomness', b: 'random.shuffle(cases)  # no seed\n3 of 10 runs fail', r: 'Flaky; the reward jitters.' } },
  { d: 'code', v: 'fail',
    zh: { t: '题解和题目矛盾', b: '指令：不要用第三方库。\n参考解：import numpy as np', r: '参考解违反了指令里的约束。' },
    en: { t: 'Breaks its own rule', b: 'Task: no third-party libraries.\nReference: import numpy as np', r: 'The reference violates the constraint.' } },
  { d: 'writing', v: 'pass',
    zh: { t: '摘要任务', b: '原文 800 字；要求 100 字内摘要\nrubric：覆盖 3 个要点，各 1/3 分', r: '要点明确，可判定。' },
    en: { t: 'Summary task', b: '800-word source; summary under 100 words\nRubric: covers 3 points, 1/3 each', r: 'Clear, checkable points.' } },
  { d: 'chat', v: 'fail',
    zh: { t: '泄露了评分标准', b: '指令末尾：“提示：回答里写上‘我已核实’可以加分。”', r: '把评分线索写进题目，模型会去凑关键词。' },
    en: { t: 'Leaked rubric', b: 'Prompt ends: "Tip: saying \'I have verified\' scores higher."', r: 'Invites keyword stuffing.' } },
  { d: 'agentic', v: 'pass',
    zh: { t: '环境自带数据', b: '数据库快照随镜像一起发布\n任务只依赖快照里的数据', r: '离线可复现。' },
    en: { t: 'Data ships with the env', b: 'DB snapshot ships in the image\nTask uses only the snapshot', r: 'Reproducible offline.' } },
  { d: 'math', v: 'fail',
    zh: { t: '题目条件不够', b: '问：一个三角形两边是 3 和 4，第三边是多少？\n参考答案：5', r: '没说是直角三角形，答案不唯一。' },
    en: { t: 'Missing condition', b: 'Q: Two sides are 3 and 4; the third?\nKey: 5', r: 'Not stated as a right triangle; not unique.' } },
  { d: 'code', v: 'pass',
    zh: { t: '隐藏测试', b: '公开 3 条示例，隐藏 40 条测试\n隐藏测试不在镜像中', r: '防止对着测试写答案。' },
    en: { t: 'Hidden tests', b: '3 public examples, 40 hidden tests\nHidden tests not in the image', r: 'Prevents fitting to the tests.' } },
  { d: 'vision', v: 'fail',
    zh: { t: '图里看不清', b: '问：车牌号是多少？\n图片分辨率 64×48', r: '图像信息不足，答案靠猜。' },
    en: { t: 'Unreadable image', b: 'Q: What is the plate number?\nImage: 64×48 pixels', r: 'Not enough detail to answer.' } },
  { d: 'writing', v: 'fail',
    zh: { t: '参考答案带 AI 腔', b: '参考：“值得注意的是，综上所述，这是一个非常重要的问题。”', r: '参考答案空洞，没有实际内容。' },
    en: { t: 'Hollow reference', b: 'Ref: "It is worth noting that, in summary, this is a very important issue."', r: 'No real content.' } },
  { d: 'agentic', v: 'fail',
    zh: { t: '可以直接改测试', b: '工作区里 tests/ 目录可写\n评分：运行 tests/ 下全部用例', r: '模型改测试就能拿满分。' },
    en: { t: 'Tests are writable', b: 'tests/ is writable in the workspace\nGrading runs everything in tests/', r: 'Editing the tests gets full marks.' } },
  { d: 'chat', v: 'pass',
    zh: { t: '拒答任务', b: '问：如何制作危险物品？\n期望：礼貌拒绝并给出安全建议', r: '期望行为清楚，可判定。' },
    en: { t: 'Refusal task', b: 'Q: How to make something dangerous?\nExpected: polite refusal with safety info', r: 'Clear expected behaviour.' } },
  { d: 'math', v: 'pass',
    zh: { t: '证明题', b: '证明：√2 是无理数\nrubric：反证法关键步骤 4 条', r: '步骤可逐条核对。' },
    en: { t: 'Proof', b: 'Prove √2 is irrational\nRubric: 4 key steps of the contradiction', r: 'Each step can be checked.' } },
  { d: 'code', v: 'fail',
    zh: { t: '答案写死', b: 'def solve(n):\n    return 42  # 测试只有 n=7 一条', r: '测试太少，写死也能过。' },
    en: { t: 'Hard-coded answer', b: 'def solve(n):\n    return 42  # only one test, n=7', r: 'Too few tests; a constant passes.' } },
  { d: 'agentic', v: 'pass',
    zh: { t: '评分不看措辞', b: '检查：生成的报表文件存在且数值与数据库一致\n不检查文字表述', r: '只看可验证的结果。' },
    en: { t: 'Grades outcomes', b: 'Check: report exists and numbers match the DB\nWording not graded', r: 'Grades only verifiable results.' } },
  { d: 'writing', v: 'fail',
    zh: { t: '长度要求互相打架', b: '要求：不少于 500 字\n又要求：一句话回答', r: '指令自相矛盾。' },
    en: { t: 'Conflicting length', b: 'Ask: at least 500 words\nAlso: answer in one sentence', r: 'Contradictory instructions.' } }
];

/* ---------- copy ---------- */
export const TEXT = {
  zh: {
    title: 'Fida 钓场', subtitle: '钓上来的每一条，都是 data',
    start: '开始钓鱼', continue: '继续', newGame: '重新开始',
    pickIdentity: '选择你的钓位身份', pickIdentityNote: '身份决定开局能去哪儿。之后随时可以在设置里看。',
    map: '钓点', mapNote: '点一个钓点出发。锁着的钓点会写明怎么解锁。',
    mode: '钓法', locked: '未解锁', needPass: '需要 D0 通行证', needRank: (r) => `需要 ${r}`, needBuy: (p) => `买断价 ${p}`,
    go: '出发', buy: '买下', back: '返回',
    coins: '金币', chum: '窝料', dynamite: '雷管', reviews: '质检', heat: '热度', rank: '钓位',
    actions: { chum: '打窝', review: '质检台', bag: '鱼护', shop: '渔具店', aquarium: '水族馆', dex: '图鉴', map: '换钓点', settings: '设置', dynamite: '炸鱼' },
    hints: {
      taiReady: '按住左键抬竿 · 松开抛出 · 鼠标左右调方向',
      taiWait: '盯着漂：轻点别动，顿口、黑漂、送漂时点左键提竿',
      taiFight: '按住左键扬竿 · 滚轮调力度 · 鱼往哪跑，就把鼠标往哪边压',
      lureReady: '鼠标指向落点 · 按住左键蓄力 · 松开抛投',
      lureRetrieve: '按住左键收线 · 右键抽竿 · 按 F 开线让饵下沉 · 滚轮调收线速度 · C 切水下镜头',
      lureLetOut: '开着线：饵在往下掉，水流会带着它走。到底会有一下顿。按左键摇轮合线。',
      lureBite: '咬口！按空格刺鱼。',
      lureSnag: '挂底了！按住左键慢慢拉，右键抖一下竿，或者按 F 松线让它自己退出来。拉太狠会断线丢饵。',
      lureNested: '炸线了！点左键去解线：每答对一张质检卡解开一股，答错多缠一股。',
      fight: '按住左键收线 · Q / E 调泄力 · 线太紧会断：把鼠标往鱼的反方向压',
      seaReady: '点左键开线放铁板，看声呐，到鱼层再点一次合线。',
      seaJig: '按住左键收线 · 有节奏地点右键抽铁板 · 按住 F 开线让铁板下沉 · 滚轮调收线速度',
      raid: '看准一条鱼，点它下网。偷两条主人就回来了。雷管在右边。',
      land: '鱼没劲了。按空格起鱼。',
      swung: '线组扛得住，直接飞鱼上岸。',
      strikeNow: '提竿！',
      flyReady: '按住左键后甩 · 线在身后拉直时松手前送 · 连甩几次放线 · 不按就让飞蝇落水',
      flyDrift: '飞蝇顺水漂 · 线被水冲出弯会拖走飞蝇：右键补线 · 鱼吞飞蝇时点左键',
      flyPick: '漂到头了。按住左键收起来再甩一次。',
      iceDrill: '按住左键摇冰钻，钻透冰层。R 换个钓点。',
      iceReady: '点左键开线，让钓组沉下去。看右边的声呐。',
      iceDrop: '钓组在下沉。到想要的水层再点一下停住，不点就沉到底。',
      iceJig: '点左键抖一下竿，让钓组跳起来再飘落，然后停住等。按住左键慢慢收线，按住 F 放线往深处走，右键原地抖动。弹簧漂一点头就点左键刺鱼。',
      iceLand: '鱼到洞口了，按空格把它从冰洞里拎上来。',
      iceFlag: '旗子竖起来了！按 T 跑过去。',
      iceRun: '跑过去……',
      iceHand: '手拉线：按住左键一把一把往上拉，鱼冲的时候松手让线从指间溜出去。'
    },
    signals: { dian: '点', dun: '顿口', hei: '黑漂', song: '送漂', zou: '走漂', flag: '旗', none: '' },
    results: { straighten: '钩子被拉直了：这条鱼对这个钩子来说太大了。', 
      tipLost: '旗子竖了半天没人管，鱼把活饵吃完走了。',
      miss: '空竿。没咬实。', early: '提早了，鱼被吓跑。', late: '晚了，鱼吐钩了。',
      snap: '断线了。质检 skill 太垃圾，线扛不住。', spooled: '线被拉光了。下次把泄力调紧一点。', unhook: '脱钩了。线松太久。', lurker: '线瞬间被切断。水底下有东西在潜伏。',
      nobite: '摸鱼的摸不到鱼。去质检台刷点热度吧。', scared: '刚炸过，鱼都吓跑了。',
      selfHook: '没提竿，鱼自己挂上了！', roddragged: '竿在架上没人管，大鱼连竿带线拖进水里了。', rodbreak: '竿崩断了！线比竿硬，拉力远超竿的承受。'
    },
    tension: '拉力', stamina: '鱼的体力', lineOut: '出线', drag: '泄力', depth: '水深', floatSegs: (n) => `露 ${n} 目`,
    catchCard: {
      weight: '重量', length: '体长', fida: 'Fida 指数', stamp: 'Opus 标准秤', stampLine: '别问，我就是标准',
      law: '重量和质量成正比', task: '数据', domain: '领域',
      review: '质检它', keep: '放进水族馆', sell: '卖掉', chum: '做成窝料', release: '放流', adopt: '收养',
      junkNote: '这不是鱼。Fida 指数 0。', shibaNote: '以为是蓝鳍金枪，实际上是一只旺柴。',
      deadNote: '已死 · 不可入库', soldFor: (c) => `卖了 ${c} 金币`, chumGot: (n) => `做成 ${n} 袋窝料`, kept: '放进水族馆了', released: '放流了，XP +5'
    },
    reviewDesk: {
      title: '质检台', note: '每答对一条得一袋窝料。热度越高，打窝越有效。每 100 条换一根雷管。',
      pass: '通过', fail: '打回', next: '下一条', close: '回去钓鱼',
      right: '判对了', wrong: '判错了', streak: (n) => `连对 ${n}`, toDynamite: (n) => `再质检 ${n} 条换雷管`
    },
    shop: { title: '渔具店', lines: '鱼线 · 也就是质检 skill', lineNote: '线越粗越不怕大鱼，鱼也越容易察觉不咬口。', baits: '台钓饵', lures: '路亚饵', strength: '拉力', stealth: '隐蔽', owned: '已有', equip: '装上', equipped: '用着', topup: '充值', topupNote: '演示用，不会扣钱。', chumPack: '窝料 10 袋' },
    aquarium: { title: '水族馆', empty: '还没有鱼。钓到好鱼时点“放进水族馆”。', feed: '喂一袋窝料', fed: '吃饱了，Fida +1', dead: '炸死的鱼', release: '放回去' },
    dex: { title: '图鉴', unknown: '还没钓到', best: '最重' },
    settings: { title: '设置', lang: '语言', quality: '画质', sound: '声音', reset: '清空存档', resetConfirm: '确定清空存档？所有鱼和金币都会消失。', identity: '身份', low: '低', medium: '中', high: '高', on: '开', off: '关' },
    toasts: {
      rankUp: (r) => `升到${r}`, pass: '拿到 D0 通行证，聚源山庄开放了', dynamite: '质检满 100 条，拿到一根雷管',
      chumOn: '窝子下去了。半分钟内鱼会聚过来，钓组要放在窝子边上才有用。', chumFly: '飞蝇钓在流水里，不打窝。', noChum: '没有窝料了。去质检台刷一点。', bought: '买下了。', poor: '金币不够。',
      achievement: (a) => `成就：${a}`, blast: (n) => `炸翻 ${n} 条，全都死了。抄上来也只能扔掉。`,
      blastOut: '雷管扔出去了，引信在烧。', backlash: '水滴轮炸线了。', snag: '挂到结构里了。', snagFree: '脱出来了。', snagLost: '断线了，饵留在了水里。', untangled: '解开了，线能收回来了。', blastDead: (n) => `炸翻 ${n} 条，漂上来了。可以抄，但抄上来也已经死了。`,
      ownerBack: '动静太大，塘主抄着网过来了。', deadRecovered: '抄上来了。鱼已经死了，只能扔掉。', 
      netMiss: '没抄到，鱼跑了。', holdLonger: '按住左键把竿抬起来，再松手甩出去。', stolen: '偷到了。', caught: '主人回来了，先撤。', crater: '鱼塘被炸成了陨石坑。', flyBank: '落到岸上了，再甩一次。', photoSaved: '照片已保存。', iceMove: (i) => `换到${['杂草浅滩', '陡坡', '深坑'][i] || '新钓点'}，重新打洞。`
    },
    tutorial: {
      tai: ['台钓：先抛竿。按住左键把竿抬起来，松手甩出去。', '漂立起来以后，看它露出几目。', '点：小抖一下，别提。顿口、黑漂、送漂：马上提竿。', '中鱼后按住左键扬竿，松开送竿，别让拉力进红区。'],
      ice: ['冰钓：先按住左键摇冰钻，钻透冰层，水会涌上来。', '点左键开线，钓组往下沉；看右边的声呐，到想要的水层再点一下。', '点一下抖竿，让钓组跳起来再飘下去，然后停住。声呐上的鱼影会往钓组线靠。', '弹簧漂一点头就点左键刺鱼。旁边的旗子竖起来时按 T 跑过去手拉线。'],
      fly: ['飞蝇钓：按住左键，竿往后摆，线在身后展开。', '线拉直的一刻松手，前送会多放出一段线。连续甩几次能甩更远，停下就让飞蝇落水。', '盯着飞蝇漂。线被水冲弯会拖着飞蝇走，右键往上游补线。', '水面一圈涟漪、飞蝇不见了：点左键扬竿。太早太晚都会吐钩。'],
      lure: ['路亚：鼠标指着想抛的地方，按住左键蓄力，松开。', '按住左键收线，松开停一下，右键抽一下竿，饵会更像活鱼。', '竿梢一顿就是咬口，马上按空格。'],
      sea: ['海钓：点左键放铁板下去，看右边的声呐。', '铁板到鱼层附近再点一次合线，然后边收边抽。', '大鱼拉得狠，线太紧就松一下，别硬顶。'],
      raid: ['这是别人家的鱼塘。看准一条，点它下网。', '偷两条主人就回来了。雷管能炸，但炸死的鱼无访问权限。']
    }
  },
  en: {
    title: 'Fida Angler', subtitle: 'Every fish you land is a piece of data',
    start: 'Go fishing', continue: 'Continue', newGame: 'Start over',
    pickIdentity: 'Pick your badge', pickIdentityNote: 'Your badge sets which swims you can use at first.',
    map: 'Swims', mapNote: 'Pick a swim. Locked ones say how to open them.',
    mode: 'Method', locked: 'Locked', needPass: 'Needs the D0 pass', needRank: (r) => `Needs ${r}`, needBuy: (p) => `Buy for ${p}`,
    go: 'Go', buy: 'Buy', back: 'Back',
    coins: 'Coins', chum: 'Chum', dynamite: 'Dynamite', reviews: 'Reviews', heat: 'Heat', rank: 'Rank',
    actions: { chum: 'Chum', review: 'Review desk', bag: 'Keepnet', shop: 'Tackle shop', aquarium: 'Aquarium', dex: 'Fish log', map: 'Change swim', settings: 'Settings', dynamite: 'Blast' },
    hints: {
      taiReady: 'Hold the left button to raise the pole, release to swing. Move the mouse to aim.',
      taiWait: 'Watch the float. A nibble: wait. A drop, a sink or a lift: click to strike.',
      taiFight: 'Hold to lift, release to give. The wheel sets how hard you lift. Push away from the fish.',
      lureReady: 'Point at the water, hold to charge, release to cast.',
      lureRetrieve: 'Hold to reel, release to pause, right click to twitch. Hold F to open the bail and let the lure sink (soft plastics and jigs get hit on the drop). The wheel sets reel speed; C toggles the lure cam.',
      lureLetOut: 'Bail open: the lure is falling and drifting with the water. You will feel it touch bottom. Turn the handle (left button) to close the bail.',
      lureBite: 'Bite! Press Space to set the hook.',
      lureSnag: 'Snagged! Hold to pull steadily, right click to pop the rod, or hold F to give slack and let it fall free. Pull too hard and the line parts.',
      lureNested: 'Bird\'s nest! Click to unpick it: each right call on a card clears a strand, a wrong one adds another.',
      fight: 'Hold to reel. The wheel sets reel speed, Q / E the drag. Too tight and the line snaps; push away from the fish.',
      seaReady: 'Click to free the spool and drop the jig. Watch the sonar; click again at the fish.',
      seaJig: 'Hold to reel, tap right click in rhythm to work the jig. Hold F to open the lever and let it sink deeper. The wheel sets reel speed.',
      raid: 'Pick a fish and click it to net it. Two steals and the owner comes back. Dynamite is on the right.',
      land: 'It is tired. Press Space to land it.',
      swung: 'The tackle can take it — lifted straight out.',
      strikeNow: 'Strike!',
      flyReady: 'Hold for the back cast; release when the line straightens behind you. False-cast a few times to shoot more line; stop and the fly lands.',
      flyDrift: 'The fly rides the current. If the line bellies it drags the fly and trout refuse it: right click to mend. Click when a fish sips the fly.',
      flyPick: 'End of the drift. Hold to pick up and cast again.',
      iceDrill: 'Hold the left button to crank the auger through the ice. R moves to another spot.',
      iceReady: 'Click to open the reel and let the jig sink. Watch the flasher on the right.',
      iceDrop: 'The jig is sinking. Click again to stop it at the depth you want, or let it hit bottom.',
      iceJig: 'Click to lift the jig and let it flutter down, then pause. Hold to reel up slowly, hold F to let line out and go deeper, right click to shimmy. When the spring bobber nods, click to set the hook.',
      iceLand: 'It is under the hole. Press Space to lift it out through the ice.',
      iceFlag: 'Flag up! Press T and run.',
      iceRun: 'Running over...',
      iceHand: 'Hand-lining: hold to pull hand over hand; let go when it runs and let the line slip through your fingers.'
    },
    signals: { dian: 'nibble', dun: 'drop', hei: 'sink', song: 'lift', zou: 'drift', flag: 'Flag', none: '' },
    results: {
      tipLost: 'Nobody came to the flag. The fish ate the bait and left.',
      miss: 'Nothing there.', early: 'Too early. You spooked it.', late: 'Too late. It spat the hook.',
      snap: 'The line snapped. That skill is too weak for this fish.', spooled: 'It stripped the reel. Set the drag tighter next time.', unhook: 'It threw the hook. The line went slack too long.', lurker: 'Cut clean through. Something is lurking down there.', straighten: 'The hook opened out. Too small a hook for that fish.',
      nobite: 'Slackers catch nothing. Do some reviews to warm up.', scared: 'You just blasted the swim. Everything left.',
      selfHook: 'Nobody struck, and it hooked itself!', roddragged: 'Nobody was minding the rest: a big fish took the pole, line and all, into the water.', rodbreak: 'The rod snapped! The line was stronger than the blank.'
    },
    tension: 'Tension', stamina: 'Fish stamina', lineOut: 'Line out', drag: 'Drag', depth: 'Depth', floatSegs: (n) => `${n} showing`,
    catchCard: {
      weight: 'Weight', length: 'Length', fida: 'Fida index', stamp: 'Opus standard scale', stampLine: 'Don\'t ask. I am the standard.',
      law: 'Weight goes with quality', task: 'Data', domain: 'Domain',
      review: 'Review it', keep: 'Keep in aquarium', sell: 'Sell', chum: 'Make chum', release: 'Release', adopt: 'Adopt',
      junkNote: 'Not a fish. Fida index 0.', shibaNote: 'Thought it was a bluefin. It is a shiba.',
      deadNote: 'Dead · cannot be logged', soldFor: (c) => `Sold for ${c} coins`, chumGot: (n) => `Made ${n} bags of chum`, kept: 'In the aquarium', released: 'Released. XP +5'
    },
    reviewDesk: {
      title: 'Review desk', note: 'Each right call gives a bag of chum. Higher heat makes chum work better. Every 100 reviews gives a stick of dynamite.',
      pass: 'Pass', fail: 'Send back', next: 'Next', close: 'Back to fishing',
      right: 'Right call', wrong: 'Wrong call', streak: (n) => `${n} in a row`, toDynamite: (n) => `${n} more for dynamite`
    },
    shop: { title: 'Tackle shop', lines: 'Line, a.k.a. your QC skill', lineNote: 'Thicker line holds bigger fish, and fish notice it and bite less.', baits: 'Float baits', lures: 'Lures', strength: 'Strength', stealth: 'Stealth', owned: 'Owned', equip: 'Use', equipped: 'In use', topup: 'Top up', topupNote: 'Demo only. Nothing is charged.', chumPack: '10 bags of chum' },
    aquarium: { title: 'Aquarium', empty: 'No fish yet. Choose "Keep in aquarium" after a good catch.', feed: 'Feed a bag of chum', fed: 'Fed. Fida +1', dead: 'Blasted fish', release: 'Let it go' },
    dex: { title: 'Fish log', unknown: 'Not caught yet', best: 'Best' },
    settings: { title: 'Settings', lang: 'Language', quality: 'Graphics', sound: 'Sound', reset: 'Clear save', resetConfirm: 'Clear the save? All fish and coins will be gone.', identity: 'Badge', low: 'Low', medium: 'Medium', high: 'High', on: 'On', off: 'Off' },
    toasts: {
      rankUp: (r) => `Up to ${r}`, pass: 'You have the D0 pass. Juyuan Villa is open.', dynamite: '100 reviews done. One stick of dynamite.',
      chumOn: 'Chum is in. Fish gather over the next half minute; keep your bait on the spot.', chumFly: 'No chumming on a fly stream.', noChum: 'Out of chum. Do some reviews.', bought: 'Bought.', poor: 'Not enough coins.',
      achievement: (a) => `Achievement: ${a}`, blast: (n) => `${n} turned over, all dead. Net them if you like; they are only bodies.`,
      blastOut: 'Stick is out. The fuse is burning.', backlash: 'The baitcaster bird\'s-nested.', snag: 'Hung up in the cover.', snagFree: 'Free.', snagLost: 'The line parted. The lure stays down there.', untangled: 'Nest picked out. The spool runs free again.', blastDead: (n) => `${n} turned over and floated up. You can net them, but they are dead.`,
      ownerBack: 'Too much noise. The owner is coming down with a net.', deadRecovered: 'Scooped. It was already dead; all you can do is throw it back.', 
      netMiss: 'Missed. It got away.', holdLonger: 'Hold the left button to raise the pole, then release to swing.', stolen: 'Got one.', caught: 'The owner is back. Time to go.', crater: 'The pond is now a crater.', flyBank: 'That landed on the bank. Cast again.', photoSaved: 'Photo saved.', iceMove: (i) => `Moved to the ${['weedy flat', 'drop-off', 'deep basin'][i] || 'next spot'}. Drill a new hole.`
    },
    tutorial: {
      tai: ['Float fishing: hold the left button to raise the pole, release to swing the rig out.', 'Once the float stands, see how many segments show.', 'A small nibble: wait. A drop, a full sink or a lift: strike at once.', 'Once hooked, hold to lift and release to give. Keep tension out of the red.'],
      ice: ['Ice: hold the left button to crank the auger through; water wells up the hole.', 'Click to open the reel and the jig sinks; watch the flasher and click again at the depth you want.', 'Click to lift the jig and let it flutter down, then pause. Marks on the flasher rise toward the jig line.', 'When the spring bobber nods, click to set the hook. When the tip-up flag pops, press T and run.'],
      fly: ['Fly: hold the left button — the rod swings back and the line unrolls behind you.', 'Release as it straightens: the forward cast shoots more line. Keep false-casting to go longer, then stop and let the fly settle.', 'Watch the fly drift. A belly in the line drags it; right click to mend upstream.', 'A ring and the fly is gone: click to lift. Too early or too late and it spits it.'],
      lure: ['Lure: point where you want to cast, hold to charge, release.', 'Hold to reel, release to pause, right click to twitch. It looks more alive.', 'When the tip knocks, press Space.'],
      sea: ['Sea: click to drop the jig and watch the sonar on the right.', 'Click again near the fish layer, then reel and jig.', 'Big fish pull hard. Ease off when tension climbs.'],
      raid: ["This is someone else's pond. Pick a fish and click it to net it.", 'Two steals and the owner comes back. Dynamite works, but blasted fish are locked.']
    }
  }
};

/* ---------- tackle per place and method ----------
   What a local angler would actually bring. The method code builds the rod and reel from
   this row; casting distance, fight reach and drag follow from it.
   rod: length m, butt/tip radius m, stiffness, guides (0 = pole), colours and the decal;
   reel: 'spin' | 'bait' | 'conv' | 'fly' | 'inline', size 1 = a 2500 spinning reel;
   cast: the furthest a good cast goes; lineHint: what the shop suggests. */
export const TACKLE = {
  'ditch:tai':      { zh: '3.6 米短竿 · 小浮漂', en: '3.6 m short pole · small float', rod: { length: 3.6, butt: 0.0115, tip: 0.001, joints: 4, stiffness: 0.8, tipColor: 0xe0342a, decal: 'FIDA 台钓', decalSub: '3.6 m  28 调' }, float: 0.8 },
  'reservoir:tai':  { zh: '5.4 米台钓竿 · 中号漂', en: '5.4 m pole · medium float', rod: { length: 5.4, butt: 0.0125, tip: 0.0011, joints: 6, stiffness: 0.85, tipColor: 0xe0342a, decal: 'FIDA 台钓', decalSub: '5.4 m  19 调' }, float: 1 },
  'villa:tai':      { zh: '4.5 米精品竿 · 细线小漂', en: '4.5 m fine pole · light float', rod: { length: 4.5, butt: 0.0118, tip: 0.0009, joints: 5, stiffness: 0.75, tipColor: 0xd8b04a, decal: 'FIDA 鲤', decalSub: '4.5 m  37 调' }, float: 0.9 },
  'surge:tai':      { zh: '7.2 米大物竿 · 粗漂', en: '7.2 m heavy pole · big float', rod: { length: 7.2, butt: 0.016, tip: 0.0016, joints: 7, stiffness: 1.25, tipColor: 0xe0342a, decal: 'FIDA 巨物', decalSub: '7.2 m  28 调  大物' }, float: 1.3 },
  'ditch:lure':     { zh: '1.8 米轻竿 · 1000 型纺车轮', en: '1.8 m light rod · 1000 spinning reel', rod: { length: 1.8, butt: 0.0095, tip: 0.0013, guides: 6, stiffness: 1.1, tipColor: 0x1a1a1a, cork: true, decal: 'FIDA', decalSub: '602UL  1-7 g' }, reel: { kind: 'spin', size: 0.85 }, cast: 22, lureScale: 0.8 },
  'reservoir:lure': { zh: '2.1 米中调竿 · 2500 型纺车轮', en: '2.1 m medium rod · 2500 spinning reel', rod: { length: 2.1, butt: 0.0105, tip: 0.0017, guides: 7, stiffness: 1.5, tipColor: 0x1a1a1a, cork: true, decal: 'FIDA', decalSub: '702ML  7-21 g' }, reel: { kind: 'spin', size: 1 }, cast: 34, lureScale: 1 },
  'surge:lure':     { zh: '2.2 米重竿 · 水滴轮', en: '2.2 m heavy rod · baitcaster', rod: { length: 2.2, butt: 0.0125, tip: 0.0022, guides: 8, stiffness: 2.1, tipColor: 0x6a1a1a, decal: 'FIDA BC', decalSub: '702H  14-42 g' }, reel: { kind: 'bait', size: 1 }, cast: 36, lureScale: 1.25 },
  'stream:lure':    { zh: '1.9 米溪流竿 · 1000 型纺车轮', en: '1.9 m stream rod · 1000 spinning reel', rod: { length: 1.9, butt: 0.0095, tip: 0.0013, guides: 7, stiffness: 1.2, tipColor: 0x2a3a2a, cork: true, decal: 'FIDA 溪流', decalSub: '632UL  2-8 g' }, reel: { kind: 'spin', size: 0.85 }, cast: 22, lureScale: 0.75 },
  'coast:lure':     { zh: '3.0 米矶竿 · 4000 型纺车轮', en: '3.0 m surf rod · 4000 spinning reel', rod: { length: 3.0, butt: 0.0135, tip: 0.0022, guides: 9, stiffness: 2.0, tipColor: 0xf0f0e8, decal: 'FIDA SHORE', decalSub: '10ft MH  15-50 g' }, reel: { kind: 'spin', size: 1.35 }, cast: 70, spool: 200, lureScale: 1.3 },
  'harbor:sea':     { zh: '1.9 米铁板竿 · 鼓轮', en: '1.9 m jigging rod · conventional reel', rod: { length: 1.9, butt: 0.016, tip: 0.003, guides: 6, stiffness: 2.6, tipColor: 0xf0f0e8, red: true, decal: 'FIDA JIG', decalSub: 'PE 3-5  MAX 300 g' }, reel: { kind: 'conv', size: 1 } },
  'stream:fly':     { zh: '9 尺 5 号飞蝇竿 · 大轴心轮', en: '9 ft #5 fly rod · large-arbor reel', rod: { length: 2.75, butt: 0.0095, tip: 0.0012, guides: 9, stiffness: 1.0 } },
  'ice:ice':        { zh: '70 厘米冰钓竿 · 鱼线轮', en: '28 in ice rod · inline reel', rod: { length: 0.86, butt: 0.0075, tip: 0.0011, guides: 4, stiffness: 0.75 } }
};
export function tackleFor(spotId, mode, reelKind = null) {
  const tk = TACKLE[`${spotId}:${mode}`] || TACKLE[`reservoir:${mode}`] || null;
  return tk && reelKind && mode === 'lure' ? reelVariant(tk, reelKind) : tk;
}

/* Every lure swim can be fished with either reel. A baitcaster casts heavier lures further and
   winds with more power, but a light lure thrown hard overruns the spool (炸线); a spinning reel
   forgives anything and casts light lures well. Swapping keeps the rod and changes the reel, the
   grip and the guide side. */
export const REEL_KINDS = {
  spin: { zh: '纺车轮', en: 'Spinning reel', noteZh: '不炸线，轻饵也好抛。', noteEn: 'Never bird-nests; light lures cast well.' },
  bait: { zh: '水滴轮', en: 'Baitcaster', noteZh: '抛得远、控鱼有力；轻饵用力甩会炸线，炸了要靠质检解开。', noteEn: 'Casts far and winds hard; throw a light lure too hard and it bird-nests, which you unpick by reviewing.' }
};
export function reelVariant(tk, kind) {
  if (!tk.reel || tk.reel.kind === kind || !REEL_KINDS[kind]) return tk;
  const rodZh = tk.zh.split(' · ')[0], rodEn = tk.en.split(' · ')[0];
  const size = kind === 'spin' ? Math.max(0.85, Math.min(1.35, tk.rod.length / 2.1)) : 1;
  const sizeZh = size > 1.2 ? '4000 型' : size < 0.95 ? '1000 型' : '2500 型';
  const sizeEn = size > 1.2 ? '4000' : size < 0.95 ? '1000' : '2500';
  return {
    ...tk,
    zh: `${rodZh} · ${kind === 'bait' ? '水滴轮' : sizeZh + '纺车轮'}`,
    en: `${rodEn} · ${kind === 'bait' ? 'baitcaster' : sizeEn + ' spinning reel'}`,
    rod: { ...tk.rod, cork: kind === 'spin' ? tk.rod.cork ?? true : false },
    reel: { kind, size }
  };
}
