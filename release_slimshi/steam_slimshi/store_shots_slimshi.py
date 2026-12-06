"""Store screenshots from a packed public build: player mode (?dev=0), HUD hidden, 1920x1080.

/root/.cache/fishplay_venv_slimshi/bin/python store_shots_slimshi.py URL OUTDIR [HANDLE]
  URL     the served build, e.g. http://127.0.0.1:8850/   HANDLE  __game (public edition, default)
Writes OUTDIR/shot_NN_<swim>_slimshi.png, title_1920_slimshi.png and shots_slimshi.json (page errors).
One headless Chromium, SwiftShader: frames are simulated, only the shots are drawn. Slow (minutes per shot).
These are drafts for the store page; a real GPU capture at higher quality is better for the final set.
"""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

url, out = sys.argv[1], Path(sys.argv[2])
H = sys.argv[3] if len(sys.argv) > 3 else '__game'
out.mkdir(parents=True, exist_ok=True)
# swim, method, time, weather: a spread of places and light (public spot ids: surge is jinghu)
CASES = [('reservoir', 'tai', 'morning', 'clear'), ('villa', 'tai', 'golden', 'clear'), ('stream', 'fly', 'morning', 'clear'),
         ('ice', 'ice', 'noon', 'clear'), ('harbor', 'sea', 'golden', 'clear'), ('coast', 'lure', 'noon', 'cloudy'),
         ('jinghu', 'lure', 'dawn', 'clear'), ('ditch', 'tai', 'dusk', 'clear')]
HIDE = '#hud, #devstats, #devchip, #devpanel, .toast, #toasts { display: none !important; }'
res = {'errors': [], 'shots': []}
sep = '&' if '?' in url else '?'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1920, 'height': 1080})
    pg.set_default_timeout(600000)
    pg.on('pageerror', lambda e: res['errors'].append(str(e)[:300]))
    pg.goto(f'{url}{sep}manual&dev=0')
    pg.wait_for_function(f'() => window.{H} && window.{H}.game')
    pg.evaluate(f"{H}.sim(8); {H}.step(2); 1")
    pg.wait_for_timeout(3000)
    pg.screenshot(path=str(out / 'title_1920_slimshi.png'))
    pg.evaluate(f"for (const m of ['tai','lure','sea','fly','ice']) {H}.profile.tutorial[m] = true; 1")
    for i, (spot, mode, t, w) in enumerate(CASES, 1):
        try:
            pg.evaluate(f"{H}.ui.go('{spot}', '{mode}'); {H}.game.setTime('{t}', '{w}'); {H}.sim(40); 1")
            pg.add_style_tag(content=HIDE)
            pg.evaluate(f"{H}.step(2); 1")
            f = out / f'shot_{i:02d}_{spot}_slimshi.png'
            pg.screenshot(path=str(f))
            res['shots'].append({'file': f.name, 'spot': spot, 'mode': mode, 'time': t, 'weather': w,
                                 'state': pg.evaluate(f'() => {H}.state().spot')})
            print('shot', f, flush=True)
        except Exception as e:
            res['errors'].append(f'{spot}/{mode}: {str(e)[:200]}')
    b.close()
(out / 'shots_slimshi.json').write_text(json.dumps(res, indent=1, ensure_ascii=False))
print(json.dumps(res, indent=1, ensure_ascii=False))
