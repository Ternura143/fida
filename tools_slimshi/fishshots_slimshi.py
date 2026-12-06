"""Shoot several fish-lab pages in one browser: python fishshots_slimshi.py OUTDIR name=query [name=query ...]
Each query is appended to fishlab_slimshi.html?. Prints window.info and console problems per shot."""
import json, sys, time
from playwright.sync_api import sync_playwright
out = sys.argv[1]
jobs = [a.split('=', 1) for a in sys.argv[2:]]
W, H = 1500, 900
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for name, qs in jobs:
        if name.endswith(')'):
            pass
        w, h = W, H
        if '&size=' in qs:
            sz = qs.split('&size=')[1].split('&')[0]; w, h = (int(v) for v in sz.split('x'))
        pg = b.new_page(viewport={'width': w, 'height': h})
        logs = []
        pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: logs.append('[pageerror] ' + str(e)))
        t0 = time.time()
        pg.goto('http://127.0.0.1:8812/labs_slimshi/fishlab_slimshi.html?' + qs)
        try:
            pg.wait_for_function('() => window.done', timeout=200000)
        except Exception as e:
            print(name, 'timeout', e)
        pg.screenshot(path=f'{out}/{name}.png')
        print(name, f'{time.time()-t0:.0f}s', json.dumps(pg.evaluate('() => window.info || null'))[:300], 'problems:', len(logs))
        for l in logs[:8]:
            print('   ', l[:400])
        pg.close()
    b.close()
