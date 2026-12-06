"""Hand look: what each hand looks like from the player's own eye, cropped and magnified.

python handlook_slimshi.py OUTDIR [--only tai,spin,...] [--url URL] [--zoom 2]

The eye camera is 0.45-0.6 m from the hands, so the player sees the hands at exactly the
distance the close-up is judged at. This renders that frame and crops a square round each
hand (the crop is scaled up, no re-render, so the pixels are the ones the player sees), then a
sheet per method: the eye, the right hand and the left hand.
"""
import os, sys, re
from pathlib import Path
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
OUT = Path(args[0]); OUT.mkdir(parents=True, exist_ok=True)
ONLY = args[args.index('--only') + 1].split(',') if '--only' in args else None
url = os.environ.get('FIDA_URL', 'http://127.0.0.1:8812/?manual&dev=1')
if '--url' in args: url = args[args.index('--url') + 1]
ZOOM = float(args[args.index('--zoom') + 1]) if '--zoom' in args else 2.0
BOX = int(args[args.index('--box') + 1]) if '--box' in args else 300

src = (Path(__file__).parent / 'audit_slimshi.py').read_text()
HELP = re.search(r'HELP = r"""(.*?)"""', src, re.S).group(1)

PLACE = r"""
() => {
  const F = window.__fida, g = F.game, T = F.THREE;
  const out = {};
  for (const s of ['right', 'left']) {
    const a = g.arms[s];
    if (!a.group.visible) { out[s] = null; continue; }
    const p = a.hand.group.getWorldPosition(new T.Vector3());
    out[s] = { d: +p.distanceTo(g.camera.position).toFixed(2), p: p.toArray().map((v) => +v.toFixed(3)) };
  }
  return out;
}
"""

# Look at a hand through the game's own camera at a narrow field of view: the pixels are the
# scene rendered from the eye's position and height, only magnified, so shading, aliasing and
# the glove's material are exactly what the player sees at that distance.
ZOOM_TO = r"""
(which) => {
  const F = window.__fida, g = F.game, T = F.THREE, E = F.engine;
  const a = g.arms[which];
  const p = a.hand.group.getWorldPosition(new T.Vector3());
  const cam = new T.PerspectiveCamera(2 * Math.atan(0.30 / 2 / p.distanceTo(g.camera.position)) * 180 / Math.PI, 16 / 9, 0.02, 200);
  cam.layers.enableAll();
  cam.position.copy(g.camera.position);
  cam.up.set(0, 1, 0);
  cam.lookAt(p);
  cam.updateMatrixWorld();
  // draw straight to the canvas with this camera: the same scene, lights and materials as the
  // player's frame, only a narrower lens from the same eye
  const R = E.renderer;
  if (E.composer && E.composer.render) { E.composer.render(); }
  R.render(E.renderPass ? E.renderPass.scene : g.scene, cam);
  window.__zoomCam = cam;
  return 1;
}
"""
RESTORE = r"""
() => {
  const F = window.__fida, g = F.game;
  const s = window.__camSave;
  if (s) { const c = g.camera; c.fov = s.fov; c.up.copy(s.up); c.quaternion.copy(s.q); c.updateProjectionMatrix(); c.updateMatrixWorld(); window.__camSave = null; }
  return 1;
}
"""

CASES = {
  'tai':  ('reservoir', 'tai',  [('wait', "A.ticks(90)"), ('fight', "const m=__fida.game.mode; m.forceHook(); A.ticks(8); A.fightTick(50)")]),
  'spin': ('reservoir', 'lure', [('retrieve', "__fida.aim(0.05,0.05); __fida.hold(true); A.ticks(22); __fida.hold(false); let n=0; while(__fida.game.mode.state!=='retrieve' && n++<300) __fida.tick(); __fida.hold(true); A.ticks(24)"),
                                   ('fight', "__fida.game.mode.forceHook(); A.ticks(6); A.fightTick(50)")]),
  'bait': ('surge', 'lure',   [('idle', "A.ticks(20)"),
                                ('fight', "__fida.game.mode.forceHook(); A.ticks(6); A.fightTick(50)")]),
  'sea':  ('harbor', 'sea',   [('jig', "A.ticks(20)"),
                                ('fight', "__fida.game.mode.forceHook(); A.ticks(6); A.fightTick(50)")]),
  'fly':  ('stream', 'fly',   [('drift', "const m=__fida.game.mode; __fida.hold(true); A.ticks(12); let n=0; while(m.strokeT<m.strokeLen && n++<200) __fida.tick(); __fida.hold(false); n=0; while(m.state!=='drift' && n++<400) __fida.tick(); A.ticks(30)"),
                                ('fight', "__fida.game.mode.forceHook(); A.ticks(6); A.fightTick(50)")]),
  'ice':  ('ice', 'ice',      [('jig', "const m=__fida.game.mode; __fida.hold(true); let n=0; while(m.state==='drill' && n++<500) __fida.tick(); __fida.hold(false); n=0; while(m.state!=='ready' && n++<200) __fida.tick(); __fida.hold(true); __fida.tick(); __fida.hold(false); n=0; while(m.state==='drop' && n++<600) __fida.tick(); A.ticks(20)"),
                                ('fight', "__fida.game.mode.forceHook(); A.ticks(6); A.fightTick(50)")]),
}

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
    pg.goto(url); pg.wait_for_function('() => !!window.__fida', timeout=180000); pg.wait_for_timeout(1500)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    pg.evaluate(HELP)
    for name, (spot, mode, stages) in CASES.items():
        if ONLY and name not in ONLY: continue
        pg.evaluate(f"__fida.ui.go('{spot}','{mode}'); __fida.game.setTime('noon','clear'); A.ticks(40); 1")
        pg.wait_for_timeout(500)
        for stage, js in stages:
            pg.evaluate("() => { " + js + "; return 1; }")
            pg.evaluate("__fida.step(1)")
            info = pg.evaluate(PLACE)
            pg.screenshot(path=str(OUT / f'{name}_{stage}_eye.png'))
            for s, v in info.items():
                if not v: continue
                pg.evaluate(ZOOM_TO, s)
                pg.evaluate(ZOOM_TO, s)
                pg.wait_for_timeout(60)
                pg.screenshot(path=str(OUT / f'{name}_{stage}_{s}.png'), clip={'x': 640 - BOX / 2, 'y': 360 - BOX / 2, 'width': BOX, 'height': BOX})
                pg.evaluate(RESTORE)
            print(name, stage, {k: (v and v['d']) for k, v in info.items()}, flush=True)
        pg.evaluate("() => { __fida.hold(false); const g=__fida.game; if (g.state==='reveal') g.closeReveal(); for (let i=0;i<3;i++) __fida.tick(); return 1; }")
    print('console errors:', len(errs), errs[:4])
    b.close()
