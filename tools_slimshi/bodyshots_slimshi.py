"""Body shots: the angler's own body in every swim, from the eye and from outside.

python bodyshots_slimshi.py OUTDIR [--only ice_drill,ice_seat,tai,lure,fly,sea,coast] [--time noon]

For each case: the player's view, a look-down view (legs, boots, seat), a side view of the whole
body (seat/platform/deck clipping), and close-ups of the right forearm, the cuff and the hands.
Also prints numbers: finger joints vs the held bar (contact), the lower-centre box test.
"""
import os
import re, sys, json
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

from PIL import Image

args = sys.argv[1:]
OUT = Path(args[0]); OUT.mkdir(parents=True, exist_ok=True)
ONLY = args[args.index('--only') + 1].split(',') if '--only' in args else None
TIME = args[args.index('--time') + 1] if '--time' in args else 'noon'
SEASON = args[args.index('--season') + 1] if '--season' in args else None
src = (Path(__file__).parent / 'audit_slimshi.py').read_text()
HELP = re.search(r'HELP = r"""(.*?)"""', src, re.S).group(1)

EXTRA = r"""
() => {
  const F = window.__fida, g = F.game, T = F.THREE;
  const B = window.B = {};
  const basis = () => {
    const c = g.camera, f = new T.Vector3(0, 0, -1).applyQuaternion(c.quaternion); f.y = 0; f.normalize();
    return { c, f, r: new T.Vector3(-f.z, 0, f.x), u: new T.Vector3(0, 1, 0) };
  };
  // look down by the mouse: the rig re-solves for it (the method's own bias fades as the player looks away)
  B.look = (p) => { for (let i = 0; i < 6; i++) { g.lookPitch = p; F.tick(); } g.lookPitch = p; F.step(1); g.lookPitch = 0; };
  B.bodySide = (k = 1) => { const { c, f, r } = basis(); const at = c.position.clone().add(new T.Vector3(0, -0.75, 0)).addScaledVector(f, 0.2);
    A.view(at.clone().addScaledVector(r, 2.2 * k).addScaledVector(f, 0.9).add(new T.Vector3(0, 0.25, 0)), at, 42); };
  B.bodyFront = () => { const { c, f, r } = basis(); const at = c.position.clone().add(new T.Vector3(0, -0.7, 0));
    A.view(at.clone().addScaledVector(f, 2.0).addScaledVector(r, 0.7).add(new T.Vector3(0, 0.3, 0)), at, 42); };
  B.fore = (side = 'right') => { const a = g.arms[side]; const { r, f } = basis(); const at = a.elbow.clone().lerp(a.wrist, 0.5);
    A.view(at.clone().addScaledVector(r, side === 'right' ? 0.42 : -0.42).addScaledVector(f, 0.12).add(new T.Vector3(0, 0.16, 0)), at, 40); };
  B.cuff = (side = 'right') => { const a = g.arms[side]; const { r, f } = basis(); const at = a.wrist.clone();
    A.view(at.clone().addScaledVector(r, side === 'right' ? 0.2 : -0.2).addScaledVector(f, 0.06).add(new T.Vector3(0, 0.1, 0)), at, 40); };
  B.hands = () => { const at = A.handsAt(); const { r, f } = basis();
    A.view(at.clone().addScaledVector(f, -0.25).addScaledVector(r, 0.25).add(new T.Vector3(0, 0.32, 0)), at, 45); };
  B.legs = () => { const { c, f, r } = basis(); const at = c.position.clone().add(new T.Vector3(0, -1.2, 0)).addScaledVector(f, 0.3);
    A.view(at.clone().addScaledVector(r, 1.0).addScaledVector(f, 0.9).add(new T.Vector3(0, 0.35, 0)), at, 42); };
  /* how each finger sits on the bar it holds: distance of the finger's joints from the bar's
     axis, for the rod hand (hold.at + thumb dir) */
  B.contact = () => {
    const m = g.mode; if (!m || !m.rod) return 'no rod';
    const rod = m.rod, kind = rod.kind || 'pole';
    const a = (kind === 'bait' || kind === 'conv') ? g.arms.left : g.arms.right;
    if (!a.group.visible) return 'rod hand hidden';
    const ax = rod.axis.clone().normalize();
    const d = (q) => { const v = q.clone().sub(rod.base); return +((v.sub(ax.clone().multiplyScalar(v.dot(ax))).length()) * 1000).toFixed(0); };
    const bones = {}; a.hand.group.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    const row = {};
    for (const f of ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger', 'thumb']) {
      row[f.split('-')[0]] = ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip'].map((p) => bones[f + '-' + p] ? d(bones[f + '-' + p].getWorldPosition(new T.Vector3())) : null);
    }
    return kind + ' mm from rod axis ' + JSON.stringify(row);
  };
  B.box = () => { const b = g.arms; return JSON.stringify({ R: b.right.group.visible && b.inBox(g.camera, b.right), L: b.left.group.visible && b.inBox(g.camera, b.left) }); };
  return 1;
}
"""

CASES = {
  'ice_drill': ('ice', 'ice', [], ['eye', 'side', 'fore', 'cuff']),
  'ice_crank': ('ice', 'ice', ["F.hold(true); A.ticks(14);"], ['eye', 'side']),
  'ice_crank2': ('ice', 'ice', ["F.hold(true); A.ticks(19);"], ['eye', 'side']),
  'ice_seat': ('ice', 'ice', ["F.hold(true); let n=0; const m=g.mode; while (m.state==='drill' && n++<400) F.tick(); F.hold(false); n=0; while (m.state!=='ready' && n++<300) F.tick(); A.ticks(80);"], ['eye', 'down', 'side', 'front', 'legs']),
  'tai': ('reservoir', 'tai', [], ['eye', 'down', 'side', 'legs', 'fore', 'cuff']),
  'lure': ('reservoir', 'lure', [], ['eye', 'down', 'side', 'legs', 'fore', 'cuff', 'hands']),
  'fly': ('stream', 'fly', [], ['eye', 'down', 'fore', 'hands']),
  'sea': ('harbor', 'sea', [], ['eye', 'side', 'fore', 'hands']),
  'coast': ('coast', 'lure', [], ['eye', 'down', 'side', 'legs']),
  'villa': ('villa', 'tai', [], ['eye', 'down', 'side', 'legs']),
  'hands_lure': ('reservoir', 'lure', [], ['eye', 'hands', 'cuff']),
  'surge': ('surge', 'lure', [], ['eye', 'side', 'fore', 'hands']),
  'surge_cast': ('surge', 'lure', ["F.aim(0.05, 0.05); F.hold(true); A.ticks(20);"], ['eye', 'side']),
  'fly_line': ('stream', 'fly', [], ['eye', 'side', 'down']),
  'fly_back': ('stream', 'fly', ["F.hold(true); A.ticks(12);"], ['eye', 'side']),
  'fly_drift': ('stream', 'fly', ["const m=g.mode; F.hold(true); let n=0; while(m.strokeT<m.strokeLen && n++<200) F.tick(); F.hold(false); n=0; while(m.state!=='drift' && n++<400) F.tick(); A.ticks(30);"], ['eye', 'side']),
  'hands_fly': ('stream', 'fly', [], ['eye', 'hands', 'cuff']),
  'hands_sea': ('harbor', 'sea', [], ['eye', 'hands', 'cuff']),
}
SHOT = {'eye': "A.eye()", 'down': "B.look(-0.75)", 'side': "B.bodySide()", 'front': "B.bodyFront()",
        'fore': "B.fore('right')", 'cuff': "B.cuff('right')", 'hands': "B.hands()", 'legs': "B.legs()"}

sheets = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
    # --orig DIR: serve body_slimshi.js / arms_slimshi.js from DIR (compare with an older rig)
    if '--orig' in args:
        od = Path(args[args.index('--orig') + 1])
        for fn in ['body_slimshi.js', 'arms_slimshi.js']:
            body = (od / fn).read_text()
            pg.route(f'**/js_slimshi/{fn}*', (lambda b: lambda route, *_: route.fulfill(status=200, content_type='application/javascript', body=b))(body))
    pg.route('**/js_slimshi/seafood_slimshi.js', _stub_missing)
    pg.goto(os.environ.get('FIDA_URL', 'http://127.0.0.1:8812/?manual&dev=1')); pg.wait_for_function('() => !!window.__fida', timeout=180000); pg.wait_for_timeout(1500)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(HELP); pg.evaluate(EXTRA)
    for name, (spot, mode, steps, shots) in CASES.items():
        if ONLY and name not in ONLY: continue
        pg.evaluate(f"(() => {{ const F=__fida, g=F.game; F.ui.go('{spot}','{mode}'); g.setTime('{TIME}','clear'); " + (f"g.setSeason('{SEASON}'); " if SEASON else '') + "A.ticks(40); return 1; })()")
        for s in steps: pg.evaluate("(() => { const F=__fida, g=F.game; " + s + " return 1; })()")
        pg.evaluate("__fida.step(1)")
        for k in ['contact', 'box']:
            try: print(name, k, pg.evaluate(f"B.{k}()"))
            except Exception as e: print(name, k, 'ERR', str(e)[:200])
        fs = []
        for s in shots:
            pg.evaluate(f"(() => {{ {SHOT[s]}; return 1; }})()")
            f = OUT / f'{name}_{s}.png'; pg.screenshot(path=str(f)); fs.append(f)
        sh = Image.new('RGB', (640 * 3, 360 * ((len(fs) + 2) // 3)))
        for i, f in enumerate(fs): sh.paste(Image.open(f).resize((640, 360)), ((i % 3) * 640, (i // 3) * 360))
        sh.save(OUT / f'{name}_sheet.png'); print('sheet', OUT / f'{name}_sheet.png')
    print('errors', errs[:6])
    b.close()
