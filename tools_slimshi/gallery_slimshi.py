"""Gallery: one player-view frame per swim (default time and weather), plus a contact sheet.

python gallery_slimshi.py OUTDIR [--time noon] [--weather clear] [--season summer] [--only reservoir,surge] [--url URL] [--hour 17.3]
Used for whole-world look reviews: the light, haze, water and land of every place side by side.
"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image

args = sys.argv[1:]
out = Path(args[0]); out.mkdir(parents=True, exist_ok=True)
def opt(k, d=None):
    return args[args.index(k) + 1] if k in args else d
TIME, WEATHER, SEASON = opt('--time'), opt('--weather', 'clear'), opt('--season')
ONLY = opt('--only')
URL = opt('--url', 'http://127.0.0.1:8812/')
HOUR = opt('--hour')
CASES = [('ditch', 'tai'), ('reservoir', 'tai'), ('reservoir', 'lure'), ('villa', 'tai'), ('surge', 'lure'),
         ('harbor', 'sea'), ('stream', 'fly'), ('ice', 'ice'), ('coast', 'lure'), ('neighbor', 'raid')]
if ONLY:
    keep = ONLY.split(',')
    CASES = [c for c in CASES if c[0] in keep or f'{c[0]}/{c[1]}' in keep]

shots = []
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(300000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
    pg.goto(URL + ('&' if '?' in URL else '?') + 'manual&dev=1'); pg.wait_for_timeout(6000)
    pg.evaluate("__fida.sim(6); for (const m of ['tai','lure','sea','fly','ice']) __fida.profile.tutorial[m]=true; 1")
    for spot, mode in CASES:
        js = f"__fida.ui.go('{spot}','{mode}');"
        if SEASON:
            js += f"__fida.game.setSeason('{SEASON}');"
        if TIME:
            js += f"__fida.game.setTime('{TIME}','{WEATHER}');"
        elif WEATHER != 'clear':
            js += f"__fida.game.setTime(__fida.game.timeName,'{WEATHER}');"
        if HOUR:
            js += f"__fida.game.setHour({HOUR});"
        js += "__fida.sim(40); 1"
        pg.evaluate(js)
        pg.evaluate("__fida.step(2)")
        f = out / f'{spot}_{mode}.png'
        pg.screenshot(path=str(f)); shots.append(f); print('shot', f)
    b.close()
    print('errors', errs[:5])

cols = 2
W, H = 640, 360
sheet = Image.new('RGB', (W * cols, H * ((len(shots) + cols - 1) // cols)))
for i, f in enumerate(shots):
    sheet.paste(Image.open(f).resize((W, H)), ((i % cols) * W, (i // cols) * H))
sheet.save(out / 'sheet.png'); print('sheet', out / 'sheet.png')
