"""Ice: the bore while drilling (half way) and after break-through, from the eye and close up.
python iceshot_slimshi.py OUTDIR URL"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); URL = sys.argv[2]
CLOSE = """(() => { const F = window.__fida, g = F.game, m = g.mode, c = g.camera, h = m.holePos;
  const p0 = c.position.clone(), q0 = c.quaternion.clone();
  c.position.set(h.x + 0.35, 0.32, h.z + 0.3); c.lookAt(h.x, -0.12, h.z); c.updateMatrixWorld();
  g.engine.render(g.scene, c, null); c.position.copy(p0); c.quaternion.copy(q0); c.updateMatrixWorld(); return 1; })()"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.set_default_timeout(600000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto(URL + '?manual&dev=1&q=medium'); pg.wait_for_timeout(6000)
    pg.evaluate("__fida.sim(4); __fida.profile.tutorial.ice = true; __fida.ui.go('ice','ice'); __fida.game.setTime('noon','clear'); __fida.sim(30); 1")
    pg.evaluate("(() => { const F = window.__fida, m = F.game.mode; F.hold(true); let n = 0; while (m.drill < 0.5 && n++ < 400) F.tick(); return m.drill; })()")
    pg.evaluate("__fida.step(1)"); pg.screenshot(path=str(out / 'drill_eye.png'))
    pg.evaluate("__fida.hold(false); __fida.tick(); 1")
    pg.evaluate(CLOSE); pg.screenshot(path=str(out / 'drill_close.png'))
    pg.evaluate("(() => { const F = window.__fida, m = F.game.mode; F.hold(true); let n = 0; while (m.state === 'drill' && n++ < 400) F.tick(); F.hold(false); n = 0; while (m.state !== 'ready' && n++ < 300) F.tick(); return m.state; })()")
    pg.evaluate(CLOSE); pg.screenshot(path=str(out / 'through_close.png'))
    print('errors', errs[:5])
    b.close()
