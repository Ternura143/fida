"""Grip lab runner: one rod held by the body rig per tackle, close-ups and skin numbers.

python griplab_slimshi.py OUTDIR [spin,bait,...] [--url BASE] [--q extra=1]
Writes OUTDIR/grip_<kind>.png and prints, per hand and finger, penetration/gap in mm for the
proximal, intermediate and distal phalanx ('pen/gap'; a negative gap is the same penetration).
"""
import os, sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright

args = sys.argv[1:]
OUT = Path(args[0]); OUT.mkdir(parents=True, exist_ok=True)
kinds = args[1].split(',') if len(args) > 1 and not args[1].startswith('--') else ['spin', 'bait', 'conv', 'fly', 'inline', 'pole']
base = os.environ.get('FIDA_BASE', 'http://127.0.0.1:8846')
if '--url' in args: base = args[args.index('--url') + 1]
extra = args[args.index('--q') + 1] if '--q' in args else ''
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.set_default_timeout(240000)
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.on('console', lambda m: errs.append(m.text[:300]) if m.type == 'error' else None)
    for k in kinds:
        pg.goto(f'{base}/labs_slimshi/griplab_slimshi.html?k={k}&{extra}')
        pg.wait_for_function('() => window.done || window.report === undefined && false', timeout=240000) if False else pg.wait_for_function('() => !!window.done', timeout=240000)
        rep = pg.evaluate('window.report')
        pg.screenshot(path=str(OUT / f'grip_{k}{("_" + extra.replace("=", "").replace("&", "_")) if extra else ""}.png'))
        print(k, 'first', rep.get('firstMs'), 'ms  steady', rep.get('steadyMs'), 'ms')
        print('   how', rep.get('how'))
        for s in ('right', 'left'):
            if s in rep:
                print('  ', s, '  '.join(f'{f}:{v}' for f, v in rep[s].items()))
    print('errors', len(errs), errs[:5])
    b.close()
