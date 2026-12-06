"""Rain look check: a few swims in rain at noon and dusk, the player view plus a low view of the
water and a look at the ground. python rainshot_slimshi.py OUTDIR URL [spot,mode ...]"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); URL = sys.argv[2]
CASES = [a.split(',') for a in sys.argv[3:]] or [['reservoir', 'tai'], ['ditch', 'tai']]
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.set_default_timeout(600000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto(URL + '?manual&dev=1&q=medium'); pg.wait_for_timeout(6000)
    pg.evaluate("__fida.sim(4); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    for spot, mode in CASES:
        for tm in ['noon', 'dusk']:
            pg.evaluate(f"__fida.ui.go('{spot}','{mode}'); __fida.game.setTime('{tm}','rain'); for (let i = 0; i < 300; i++) __fida.tick(); __fida.step(1); 1")
            pg.screenshot(path=str(out / f'{spot}_{tm}_eye.png'))
            pg.evaluate("""(() => { const F = window.__fida, g = F.game, a = g.spot.angler, c = g.camera;
              const p0 = c.position.clone(), q0 = c.quaternion.clone();
              const L = g.spot.look; c.position.set(a.x, a.y - 0.2, a.z); c.lookAt(a.x + L.x * 6, a.y - 1.6, a.z + L.z * 6); c.updateMatrixWorld();
              g.engine.render(g.scene, c, null); c.position.copy(p0); c.quaternion.copy(q0); c.updateMatrixWorld(); return 1; })()""")
            pg.screenshot(path=str(out / f'{spot}_{tm}_down.png'))
            print('shot', spot, tm, pg.evaluate("__fida.game.fx.rainAmt.toFixed(2) + ' wet ' + __fida.game.fx.spot ? 1 : 0"))
    print('errors', errs[:5])
    b.close()
