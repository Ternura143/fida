"""Lead box check: fight a fish in every method and count, for every frame where the fish is being
led in (lead > 0.5: the fight's `close`, or how far up the bore it is on the ice), whether either
arm (upper arm, forearm or hand, grown by the sleeve's radius) falls inside the lower-centre box
(|x| < 0.5, -0.9 < y < 0 in NDC) the fish is drawn into.

python leadbox_slimshi.py [--only tai,lure,sea,fly,ice,coast] [--shots OUTDIR]
"""
import os
import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright

def _stub_missing(route, req):
    """Another session sometimes imports a module it has not written yet: answer with a stub,
    so the harness still runs. A real file is served untouched."""
    r = route.fetch()
    if r.status < 400:
        route.fulfill(response=r)
    else:
        route.fulfill(status=200, content_type='application/javascript',
                      body="export const SEAFOOD_LOOKS = {}; export function buildSeafood() { return null; }")

ONLY = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
SHOTS = Path(sys.argv[sys.argv.index('--shots') + 1]) if '--shots' in sys.argv else None
CASES = [('tai', 'reservoir', 'tai', 'crucian', 28), ('lure', 'reservoir', 'lure', 'bass', 45), ('sea', 'harbor', 'sea', 'seabream', 50),
         ('fly', 'stream', 'fly', 'rainbow', 45), ('ice', 'ice', 'ice', 'perch', 30), ('coast', 'coast', 'lure', 'seabass', 55), ('bait', 'surge', 'lure', 'bass', 45)]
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
  const S = { n: 0, R: 0, L: 0, worst: 0 };
  let n = 0;
  while (m.state === 'fight' && !m.fight.canLand && n++ < 4000) {
    const f = m.fight;
    const limit = mode === 'tai' ? f.lineKg * 0.65 : (f.dragKg || f.lineKg) * 0.85;
    F.hold(f.tension < limit && f.behaviour !== 'jump'); F.tick();
    const lead = mode === 'ice' ? (m.holeK || 0) : (f.close || 0);
    if (lead > 0.5) { S.n++; const A2 = g.arms; for (const [nm, a] of [['R', A2.right], ['L', A2.left]]) if (a.group.visible && A2.inBox(g.camera, a)) { S[nm]++; S.worst = Math.max(S.worst, lead); if (!S.why) S.why = [nm, A2.inBox(g.camera, a, true)]; } }
  }
  F.hold(false); ticks(20);
  const fp = m.fishPos || (m.fish && m.fish.group.position);
  const q = fp.clone().project(g.camera);
  const c = g.camera.position;
  const wy = g.water ? g.water.heightAt(fp.x, fp.z, g.time) : 0;
  return { box: S, state: m.state, can: m.fight && m.fight.canLand, close: m.fight && +(m.fight.close || 0).toFixed(2),
           scr: [+q.x.toFixed(2), +q.y.toFixed(2)], horiz: +Math.hypot(fp.x - c.x, fp.z - c.z).toFixed(2), belowSurface: +(wy - fp.y).toFixed(2) };
}
"""
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
    # --orig DIR: serve body_slimshi.js / arms_slimshi.js from DIR instead (compare with an older rig)
    if '--orig' in sys.argv:
        od = Path(sys.argv[sys.argv.index('--orig') + 1])
        for fn in ['body_slimshi.js', 'arms_slimshi.js']:
            body = (od / fn).read_text()
            pg.route(f'**/js_slimshi/{fn}*', (lambda b: lambda route, *_: route.fulfill(status=200, content_type='application/javascript', body=b))(body))
    pg.route('**/js_slimshi/seafood_slimshi.js', _stub_missing)
    pg.goto(os.environ.get('FIDA_URL', 'http://127.0.0.1:8812/?manual&dev=1')); pg.wait_for_function('() => !!window.__fida', timeout=180000); pg.wait_for_timeout(1500)
    pg.evaluate("__fida.sim(6); 1")
    for name, spot, mode, sp, L in CASES:
        print('..', name, flush=True)
        r = pg.evaluate(JS, [spot, mode, sp, L])
        S = r.get('box', {})
        ok = S.get('R', 0) == 0 and S.get('L', 0) == 0
        bad += not ok
        print('ok  ' if ok else 'FAIL', name, 'lead>0.5 frames', S.get('n'), 'right in box', S.get('R'), 'left in box', S.get('L'), '| close', r.get('close'), 'first', S.get('why'), 'fish scr', r.get('scr'))
        if SHOTS:
            SHOTS.mkdir(parents=True, exist_ok=True)
            pg.evaluate("__fida.step(1)"); pg.screenshot(path=str(SHOTS / f'{name}_lead.png'))
        pg.evaluate("(() => { const g=__fida.game; g.injectSpace = true; __fida.key && __fida.key('Space'); for (let i=0;i<200;i++) __fida.tick(); if (g.state==='reveal') g.closeReveal(); __fida.profile.devTarget=null; })()")
    print('console errors:', len(errs), errs[:3])
    b.close()
sys.exit(1 if bad else 0)
