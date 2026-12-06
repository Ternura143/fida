// Fight balance harness: runs the real createFight() from modes_slimshi.js under Node
// with a reasonable player policy, and reports outcomes per species and line.
// node balance_slimshi.mjs <path-to-modes_slimshi.js> <path-to-content_slimshi.js>
import fs from 'node:fs';

const [, , modesPath, contentPath] = process.argv;
const src = fs.readFileSync(modesPath, 'utf8');
const start = src.indexOf('export function createFight(');
let depth = 0, end = start;
for (let i = src.indexOf(') {', start) + 2; i < src.length; i++) {
  if (src[i] === '{') depth++;
  else if (src[i] === '}') { depth--; if (depth === 0) { end = i + 1; break; } }
}
const fightSrc = src.slice(start, end).replace('export function', 'function');
const helpers = `
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (cur, target, k, dt) => cur + (target - cur) * (1 - Math.exp(-k * dt));
const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const NP = new Float32Array(512); for (let i = 0; i < 512; i++) NP[i] = Math.random();
function noise1(x) { const i = Math.floor(x), f = x - i; const a = NP[i & 511], b = NP[(i + 1) & 511]; const u = f * f * (3 - 2 * f); return a + (b - a) * u; }
const bus = { emit() {} };
`;
const createFight = new Function(`${helpers}\n${fightSrc}\nreturn createFight;`)();

const content = await import(contentPath);
const { SPECIES, LINES } = content;

function catchOf(id, q) {
  const sp = SPECIES[id];
  const t = Math.min(1, Math.max(0, Math.pow(q / 100, 0.9)));
  const L = sp.len[0] + (sp.len[1] - sp.len[0]) * t;
  return { kind: 'fish', id, weightKg: sp.a * Math.pow(L, sp.b) / 1000, power: sp.power, run: sp.run, jump: sp.jump };
}

function play(c, mode, line, { skill = 0.8 } = {}) {
  const lineKg = line.breakKg;
  const dragKg = mode === 'tai' ? null : lineKg * 0.55;
  const f = createFight(c, { mode, lineKg, dragKg, maxDist: mode === 'tai' ? 3.9 : mode === 'sea' ? 220 : 110, landDist: 2.4 });
  f.dist = mode === 'tai' ? 3 : mode === 'sea' ? 30 : 15;
  const dt = 1 / 30;
  let lift = false;
  for (let i = 0; i < 30 * 600; i++) {
    // a decent player: pull while tension is comfortable, give when it climbs, press against the run
    const r = f.tension / lineKg;
    if (Math.random() < skill) lift = r < (lift ? 0.72 : 0.5);
    if (f.behaviour === 'jump' && Math.random() < skill) lift = false;     // bow to a jumping fish
    const side = -Math.sign(f.lateral || 1) * (Math.random() < skill ? 0.8 : 0);
    f.step(dt, { lift, reel: lift, side, pump: false });
    if (f.result) return { r: f.result, t: i * dt };
    if (f.canLand) return { r: 'land', t: i * dt };
  }
  return { r: 'timeout', t: 600 };
}

const cases = [
  ['crucian', 'tai'], ['carp', 'tai'], ['grasscarp', 'tai'], ['koi', 'tai'], ['blackcarp', 'tai'], ['giant', 'tai'],
  ['bass', 'lure'], ['culter', 'lure'], ['snakehead', 'lure'],
  ['seabream', 'sea'], ['grouper', 'sea'], ['bluefin', 'sea'], ['marlin', 'sea']
];
const N = 200;
for (const [id, mode] of cases) {
  const row = [];
  for (const line of LINES) {
    let land = 0, snap = 0, unhook = 0, tsum = 0, tout = 0;
    for (let k = 0; k < N; k++) {
      const q = 20 + Math.random() * 75;
      const out = play(catchOf(id, q), mode, line);
      if (out.r === 'land') { land++; tsum += out.t; } else if (out.r === 'snap') snap++; else if (out.r === 'timeout') tout++; else unhook++;
    }
    row.push(`${line.id}: ${String(Math.round(land / N * 100)).padStart(3)}% sn${String(Math.round(snap / N * 100)).padStart(3)} un${String(Math.round(unhook / N * 100)).padStart(3)} to${String(Math.round(tout / N * 100)).padStart(3)} ${land ? (tsum / land).toFixed(0).padStart(3) : '  -'}s`);
  }
  console.log(`${id.padEnd(10)} ${mode.padEnd(4)} | ${row.join(' | ')}`);
}
