"""Endgame audit: for each method, hook a fish, fight it to the point it can be netted, and
shoot the player's view there plus a side view, then the net going in. Prints where the fish is
on screen and how far from the angler, so close-in problems (fish under the hands, out of frame,
in the bank, net through the deck) show up as numbers as well as pictures.

python endgame_slimshi.py OUTDIR [--only tai,lure,...]
"""
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright

OUT = Path(sys.argv[1]); OUT.mkdir(parents=True, exist_ok=True)
ONLY = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
CASES = [('tai', 'reservoir', 'tai', 'crucian', 28), ('lure', 'reservoir', 'lure', 'bass', 45), ('sea', 'harbor', 'sea', 'seabream', 50),
         ('fly', 'stream', 'fly', 'rainbow', 45), ('ice', 'ice', 'ice', 'perch', 30), ('coast', 'coast', 'lure', 'seabass', 55)]
if ONLY: CASES = [c for c in CASES if c[0] in ONLY]

JS = r"""
async ([spot, mode, species, len]) => {
  const F = window.__fida, g = F.game, T = F.THREE;
  const ticks = (n) => { for (let i = 0; i < n; i++) F.tick(); };
  F.profile.tutorial[mode] = true;
  F.profile.devTarget = { id: species, len };
  F.ui.go(spot, mode); ticks(40);
  const m = g.mode;
  if (m.structures) m.structures.items.length = 0;
  if (mode === 'tai') { F.hold(true); ticks(14); F.hold(false); ticks(160); }
  else if (mode === 'lure') { F.aim(0.05, 0.05); F.hold(true); ticks(30); F.hold(false); let n = 0; while (m.state !== 'retrieve' && n++ < 300) F.tick(); F.hold(true); ticks(30); }
  else if (mode === 'sea') { F.hold(true); F.tick(); F.hold(false); ticks(90); }
  else if (mode === 'fly') { for (let k = 0; k < 3; k++) { F.hold(true); F.tick(); let n = 0; while (m.strokeT < m.strokeLen && n++ < 200) F.tick(); F.hold(false); F.tick(); n = 0; while (m.strokeT < m.strokeLen * 0.9 && n++ < 200) F.tick(); } let n = 0; while (m.state !== 'drift' && n++ < 300) F.tick(); }
  else if (mode === 'ice') { F.hold(true); let n = 0; while (m.state === 'drill' && n++ < 400) F.tick(); F.hold(false); n = 0; while (m.state !== 'ready' && n++ < 200) F.tick(); F.hold(true); F.tick(); F.hold(false); n = 0; while (m.state === 'drop' && n++ < 600) F.tick(); }
  m.forceHook && m.forceHook(); ticks(10);
  if (!m.fight) return { err: 'no fight', state: m.state };
  m.fight.stamina = Math.min(m.fight.stamina, 0.35);
  let n = 0;
  while (m.state === 'fight' && !m.fight.canLand && n++ < 4000) {
    const f = m.fight;
    const limit = mode === 'tai' ? f.lineKg * 0.65 : (f.dragKg || f.lineKg) * 0.85;
    F.hold(f.tension < limit && f.behaviour !== 'jump'); F.tick();
  }
  F.hold(false); ticks(20);
  const fp = m.fishPos || (m.fish && m.fish.group.position);
  const q = fp.clone().project(g.camera);
  const c = g.camera.position;
  const wy = g.water ? g.water.heightAt(fp.x, fp.z, g.time) : 0;
  return { state: m.state, can: m.fight && m.fight.canLand, close: m.fight && +(m.fight.close || 0).toFixed(2),
           scr: [+q.x.toFixed(2), +q.y.toFixed(2)], horiz: +Math.hypot(fp.x - c.x, fp.z - c.z).toFixed(2), belowSurface: +(wy - fp.y).toFixed(2) };
}
"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
    pg.goto('http://127.0.0.1:8812/?manual&dev=1'); pg.wait_for_timeout(6000)
    pg.evaluate("__fida.sim(6); 1")
    HELP = __import__('re').search(r'HELP = r"""(.*?)"""', (Path(__file__).parent / 'audit_slimshi.py').read_text(), __import__('re').S).group(1)
    pg.evaluate(HELP)
    for name, spot, mode, sp, L in CASES:
        r = pg.evaluate(JS, [spot, mode, sp, L])
        print(name, json.dumps(r))
        pg.evaluate("__fida.step(1)"); pg.screenshot(path=str(OUT / f'{name}_1eye.png'))
        pg.evaluate("A.side()"); pg.screenshot(path=str(OUT / f'{name}_2side.png'))
        pg.evaluate("A.fish()"); pg.screenshot(path=str(OUT / f'{name}_3fish.png'))
        # the net
        pg.evaluate("(() => { const g=__fida.game; g.injectSpace = true; __fida.key && __fida.key('Space'); for (let i=0;i<40;i++) __fida.tick(); })()")
        pg.evaluate("__fida.step(1)"); pg.screenshot(path=str(OUT / f'{name}_4net.png'))
        pg.evaluate("A.netv()"); pg.screenshot(path=str(OUT / f'{name}_5netside.png'))
        pg.evaluate("(() => { for (let i=0;i<160;i++) __fida.tick(); const g=__fida.game; if (g.state==='reveal') g.closeReveal(); __fida.profile.devTarget=null; })()")
    print('errors', errs[:5])
    b.close()

from PIL import Image
for name, *_ in CASES:
    fs = [OUT / f'{name}_{k}.png' for k in ['1eye', '2side', '3fish', '4net', '5netside']]
    fs = [f for f in fs if f.exists()]
    if not fs: continue
    W = Image.new('RGB', (640 * 3, 360 * 2))
    for i, f in enumerate(fs): W.paste(Image.open(f).resize((640, 360)), ((i % 3) * 640, (i // 3) * 360))
    W.save(OUT / f'{name}_sheet.png')
