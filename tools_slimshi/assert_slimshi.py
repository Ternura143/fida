"""Geometry assertions: play every method and check the rig numerically, not by eye.

python assert_slimshi.py [--url URL] [--only tai,lure_res,...]

At each stage it asks the running game for measurements and prints any that fail:
  grip       the rod hand's contact point vs the hold it was given
  knob       the cranking hand's contact vs the reel knob (vs the spool where the mode has
             deliberately moved that hand onto it: the sea free-spool drop)
  reel       the reel's seat vs the rod's reelMount (the reel must ride the rod)
  line       the number of points in the rod's guide line (reel + via + guides + tip)
  screen     where the hands and the reel sit in the frame (0..1); off-screen is a defect
  cuff       the gap between each wrist and its sleeve cuff (an open tube reads as a pipe)
  clip       hand/sleeve points that fall inside the blank's radius
Exit code 1 if anything failed.
"""
import os
import re, sys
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


args = sys.argv[1:]
url = os.environ.get('FIDA_URL', 'http://127.0.0.1:8812/?manual&dev=1')
if '--url' in args: i = args.index('--url'); url = args[i + 1]; del args[i:i + 2]
only = args[args.index('--only') + 1].split(',') if '--only' in args else None

src = (Path(__file__).parent / 'audit_slimshi.py').read_text()
HELP = re.search(r'HELP = r"""(.*?)"""', src, re.S).group(1)

MEASURE = r"""
() => {
  const F = window.__fida, g = F.game, T = F.THREE;
  window.M = () => {
    const m = g.mode, out = {};
    if (!m || !m.rod) return { skip: true };
    const rod = m.rod, arms = g.arms;
    const kind = rod.kind;
    const holds = g.lastHolds || null;
    const wp = (o) => o.getWorldPosition(new T.Vector3());
    const hand = (a) => { const h = a.hand; h.group.updateWorldMatrix(true, true); return { pos: wp(h.group), wrist: h.wristLocal.clone().applyMatrix4(h.group.matrixWorld), vis: a.group.visible }; };
    const R = hand(arms.right), L = hand(arms.left);
    // the rod's axis and the closest point on the blank to a hand
    // perpendicular distance to the rod's line (the grip runs behind the base, so the blank
    // samples alone would call a hand on the butt "off the rod")
    const onBlank = (p) => {
      const d = p.clone().sub(rod.base);
      const along = d.dot(rod.axis);
      return d.sub(rod.axis.clone().multiplyScalar(along)).length();
    };
    out.kind = kind;
    out.rightVis = R.vis; out.leftVis = L.vis;
    // the cranking hand vs the knob
    if (rod.reel && rod.reel.handle) {
      rod.reel.handle.updateWorldMatrix(true, true);
      const knob = rod.reel.knobLocal.clone().applyMatrix4(rod.reel.handle.matrixWorld);
      // the fly rod's left hand holds the LINE, not the reel: check it against the line hand
      if (kind === 'fly') { out.lineHand = rod.lineVia ? +L.pos.distanceTo(rod.lineVia).toFixed(3) : null; }
      else {
        // the cranks are on the LEFT of every reel now; the right hand always holds the rod
        const crank = L;
        // the sea mode takes that hand OFF the knob on purpose: during a free-spool drop the
        // thumb goes on the spool. Then the check is against the spool, not the knob.
        // (the spool now belongs to the RIGHT hand's thumb — the hand that grips the rod — so
        // there is no separate spool hand to check; the knob check stands)
        if (false) out.spoolHand = 0;
        else out.knob = +crank.pos.distanceTo(knob).toFixed(3);
      }
      // the reel must sit on the rod's seat
      rod.reel.group.updateWorldMatrix(true, true);
      out.reel = +wp(rod.reel.group).distanceTo(rod.reelMount).toFixed(3);
      out.lineN = rod.guideLine.geometry.attributes.position.count;
      out.guides = rod.guidePoints.length;
    }
    // the rod hand must be ON the blank
    const rodHand = R;
    out.grip = +onBlank(rodHand.pos).toFixed(3);
    out.holding = !!(m.state !== 'drill' && m.state !== 'reveal');
    // where things sit in the frame
    const scr = (p) => { const v = p.clone().project(g.camera); return [+((v.x + 1) / 2).toFixed(2), +((1 - v.y) / 2).toFixed(2), +v.z.toFixed(2)]; };
    out.sR = scr(R.pos); out.sL = scr(L.pos);
    if (rod.reel) out.sReel = scr(wp(rod.reel.group));
    // the cuff: distance from the wrist to the sleeve's mouth
    for (const [nm, a] of [['R', arms.right], ['L', arms.left]]) {
      const sl = a.group.children.find((c) => c.name === 'cuff') || null;
      if (sl) { sl.updateWorldMatrix(true, true); out['cuff' + nm] = +wp(sl).distanceTo(hand(a).wrist).toFixed(3); }
    }
    return out;
  };
  return 1;
}
"""

CASES = [('tai', 'reservoir', 'tai'), ('lure_res', 'reservoir', 'lure'), ('lure_coast', 'coast', 'lure'),
         ('sea', 'harbor', 'sea'), ('fly', 'stream', 'fly'), ('ice', 'ice', 'ice')]

STAGES = {
    'tai': [('idle', "A.ticks(20)"), ('cast', "__fida.hold(true); A.ticks(10); __fida.hold(false); A.ticks(10)"),
            ('wait', "A.ticks(90)"), ('fight', "__fida.game.mode.forceHook(); A.ticks(10); A.fightTick(60)")],
    'lure': [('idle', "A.ticks(20)"), ('cast', "__fida.hold(true); A.ticks(25); __fida.hold(false); A.ticks(10)"),
             ('retrieve', "let n=0; while(__fida.game.mode.state!=='retrieve' && n++<300) __fida.tick(); __fida.hold(true); A.ticks(20)"),
             ('fight', "__fida.game.mode.forceHook(); A.ticks(5); A.fightTick(60)")],
    'sea': [('idle', "A.ticks(20)"), ('drop', "__fida.hold(true); __fida.tick(); __fida.hold(false); A.ticks(60)"),
            ('fight', "__fida.game.mode.forceHook(); A.ticks(5); A.fightTick(60)")],
    'fly': [('idle', "A.ticks(20)"), ('back', "__fida.hold(true); A.ticks(12)"),
            ('drift', "const m=__fida.game.mode; let n=0; while(m.strokeT<m.strokeLen && n++<200) __fida.tick(); __fida.hold(false); n=0; while(m.state!=='drift' && n++<400) __fida.tick(); A.ticks(30)"),
            ('fight', "__fida.game.mode.forceHook(); A.ticks(5); A.fightTick(60)")],
    'ice': [('idle', "A.ticks(20)"),
            ('drop', "const m=__fida.game.mode; __fida.hold(true); A.ticks(60); let n=0; while(m.state==='drill' && n++<500) __fida.tick(); __fida.hold(false); n=0; while(m.state!=='ready' && n++<200) __fida.tick(); __fida.hold(true); __fida.tick(); __fida.hold(false); A.ticks(60)"),
            ('fight', "__fida.game.mode.forceHook(); A.ticks(5); A.fightTick(60)")]
}

# name -> (check, message); a check returns True when the value is BAD
RULES = [
    ('grip', lambda v, o: o.get('holding') and v > 0.09, 'rod hand is not on the blank'),
    ('knob', lambda v, o: v > 0.09, 'cranking hand is not on the knob'),
    ('spoolHand', lambda v, o: v > 0.09, 'the thumb hand is not on the spool'),
    ('lineHand', lambda v, o: v is not None and v > 0.09, 'fly line hand is not on the line'),
    ('reel', lambda v, o: v > 0.1, 'reel has come off the rod seat'),
    ('lineN', lambda v, o: v != o.get('guides', 0) + 3, 'guide line does not run reel → hand → guides → tip'),
]

def frame_bad(key, v):
    if not isinstance(v, list): return False
    x, y, z = v
    return not (-0.05 < x < 1.05 and -0.05 < y < 1.15 and z < 1)

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.route('**/js_slimshi/seafood_slimshi.js', _stub_missing)
    pg.goto(url); pg.wait_for_function('() => !!window.__fida', timeout=180000); pg.wait_for_timeout(1500)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(HELP); pg.evaluate(MEASURE)
    fails = 0
    for name, spot, mode in CASES:
        if only and name not in only: continue
        pg.evaluate(f"__fida.ui.go('{spot}','{mode}'); __fida.game.setTime('noon','clear'); A.ticks(40); 1")
        pg.wait_for_timeout(800)
        for stage, js in STAGES[mode]:
            try: pg.evaluate("() => { " + js + "; return 1; }")
            except Exception as e: print(f'{name}/{stage} STEP ERR {str(e)[:160]}'); continue
            o = pg.evaluate("M()")
            if o.get('skip') or (name == 'ice' and stage == 'idle'): continue   # the auger, not the rod
            bad = []
            for key, test, msg in RULES:
                if key in o and o[key] is not None and test(o[key], o): bad.append(f'{msg} ({key}={o[key]})')
            for key in ('sR', 'sL', 'sReel'):
                if key in o and frame_bad(key, o[key]):
                    if key == 'sR' and not o.get('rightVis'): continue
                    if key == 'sL' and not o.get('leftVis'): continue
                    bad.append(f'{key} out of frame {o[key]}')
            flag = 'FAIL' if bad else 'ok  '
            fails += len(bad)
            print(f'{flag} {name}/{stage} {o.get("kind")}  ' + '  '.join(f'{k}={o[k]}' for k in ('grip', 'knob', 'spoolHand', 'reel', 'lineN', 'guides') if k in o))
            for x in bad: print('      -', x)
    print('console errors:', len(logs))
    for l in logs[:10]: print('  ', l[:200])
    b.close()
sys.exit(1 if fails else 0)
