"""World close-ups for clipping checks: named cameras per swim, relative to the angler.
python worldshots_slimshi.py OUTDIR URL [--only name,name] [--time noon] [--weather clear] [--season summer]
Each view: (swim, mode, name, from(dx,dy,dz), at(dx,dy,dz), fov) — offsets from spot.angler
(or absolute when the tuple starts with 'abs')."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
URL = sys.argv[2]
args = sys.argv[3:]
def opt(k, d=None): return args[args.index(k) + 1] if k in args else d
ONLY = opt('--only'); TIME = opt('--time', 'noon'); HOUR = opt('--hour'); WEATHER = opt('--weather', 'clear'); SEASON = opt('--season')
V = [
  ('reservoir', 'tai', 'res_platform_side', (3.2, -0.9, -1.2), (0, -1.5, -0.6), 50),
  ('reservoir', 'tai', 'res_platform_back', (-1.5, 0.6, 3.5), (0, -1.0, -0.5), 55),
  ('reservoir', 'tai', 'res_bucket', (2.2, -0.6, 0.8), (0.9, -1.3, 0.6), 45),
  ('reservoir', 'tai', 'res_pier', (-16, 0.0, -9), (-24, -2.5, -1), 50),
  ('reservoir', 'tai', 'res_pier_low', (-21, -1.2, -5), (-24, -2.6, -1), 55),
  ('reservoir', 'tai', 'res_shore', (6, 1.5, -2), (25, -2.5, -25), 50),
  ('reservoir', 'tai', 'res_bed', (2, -0.8, -3), (3, -3.5, -8), 55),
  ('reservoir', 'tai', 'res_tree', (-3, -0.5, 2), (-7.5, 0, 4), 55),
  ('villa', 'tai', 'villa_seat', (1.6, -0.6, 1.4), (0, -1.2, 0), 50),
  ('villa', 'tai', 'villa_shore', (-4, 0.5, -1), (-12, -1.5, -14), 55),
  ('stream', 'fly', 'stream_box', (0, 0, 0), (0, 0, 0), 50),
  ('stream', 'fly', 'stream_eye_down', (0.6, 0.2, 0.6), (4, -1.6, -3), 60),
  ('coast', 'lure', 'coast_cliff', (6, 4, 4), (-10, 6, 16), 55),
  ('coast', 'lure', 'coast_cliff2', (-6, 3, 2), (8, 6, 18), 55),
  ('ditch', 'tai', 'ditch_bank', (2.0, 0.2, 1.2), (-1, -1.2, -4), 55),
  ('ice', 'ice', 'ice_hole', (0.8, -0.6, 0.6), (0, -1.65, -0.9), 45),
  ('stream', 'fly', 'stream_crate', (0.6, -0.4, 3.2), (-1.4, -1.6, 1.2), 50),
  ('stream', 'fly', 'stream_feet', (0.3, -0.5, 0.4), (1.2, -1.7, -1.2), 55),
  ('coast', 'lure', 'coast_down', (0, 0, 0), (0.3, -2.4, -3.0), 60),
  ('coast', 'lure', 'coast_pools', (-4, 1.0, 3), (-7, -2.0, -0.5), 55),
]
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720}); pg.set_default_timeout(600000)
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto(URL + '?manual&dev=1&q=medium'); pg.wait_for_timeout(6000)
    pg.evaluate("__fida.sim(4); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; document.querySelectorAll('#hud,#rail').forEach(e=>e.style.visibility='hidden'); 1")
    cur = None
    for sw, mode, name, fr, at, fov in V:
        if ONLY and name not in ONLY.split(',') and sw not in ONLY.split(','): continue
        if cur != (sw, mode):
            js = f"__fida.ui.go('{sw}','{mode}');" + (f"__fida.game.setSeason('{SEASON}');" if SEASON else '') + f"__fida.game.setTime('{TIME}','{WEATHER}');" + (f"__fida.game.setHour({HOUR});" if HOUR else '') + "__fida.sim(30); 1"
            pg.evaluate(js); cur = (sw, mode)
        pg.evaluate(f"""(() => {{ const F = window.__fida, g = F.game, T = F.THREE, a = g.spot.angler;
          const c = g.camera, p0 = c.position.clone(), q0 = c.quaternion.clone(), f0 = c.fov;
          c.position.set(a.x + {fr[0]}, a.y + {fr[1]}, a.z + {fr[2]}); c.lookAt(a.x + {at[0]}, a.y + {at[1]}, a.z + {at[2]});
          c.fov = {fov}; c.updateProjectionMatrix(); c.updateMatrixWorld();
          const st = g.state; g.engine.render(g.scene, c, null);
          c.position.copy(p0); c.quaternion.copy(q0); c.fov = f0; c.updateProjectionMatrix(); c.updateMatrixWorld(); return 1; }})()""") if name != 'stream_box' else pg.evaluate("__fida.step(1)")
        f = out / f'{name}.png'; pg.screenshot(path=str(f)); print('shot', f)
    print('errors', errs[:5])
    b.close()
